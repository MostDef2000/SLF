    // 5. Match State Parser
    // ============================================================

    const MatchTimingModel = {
        OFFICIAL_MATCH_MINUTES: 90,
        REAL_MATCH_MINUTES: 36,
        GAME_MINUTES_PER_REAL_MINUTE: 90 / 36,
        // #405 F5 (C1): the 2026 generator produces the match as 19 segments of
        // 5 official minutes each; every segment is generated right before it is
        // shown, and a tactics change shifts the NEAREST segment. Segment 19
        // covers stoppage (91-95). The analytical GENERATION_WINDOWS below are
        // kept unchanged for persisted-telemetry compatibility; segment fields
        // are additive and never reinterpret historic window values (C234:
        // автозамена проверяется раз в пятиминутку).
        SEGMENT_MINUTES: 5,
        SEGMENT_COUNT: 19,
        GENERATION_WINDOWS: [
            { index: 1, from: 1, to: 15, label: '01-15', generationMinutes: 15, realMinutes: 6, phase: 'first_half' },
            { index: 2, from: 16, to: 30, label: '16-30', generationMinutes: 15, realMinutes: 6, phase: 'first_half' },
            { index: 3, from: 31, to: 45, label: '31-45', generationMinutes: 15, realMinutes: 6, phase: 'first_half' },
            { index: 4, from: 46, to: 60, label: '46-60', generationMinutes: 15, realMinutes: 6, phase: 'second_half' },
            { index: 5, from: 61, to: 75, label: '61-75', generationMinutes: 15, realMinutes: 6, phase: 'second_half' },
            { index: 6, from: 76, to: 84, label: '76-84', generationMinutes: 9, realMinutes: 3.6, phase: 'late' },
            { index: 7, from: 85, to: 90, label: '85-90', generationMinutes: 6, realMinutes: 2.4, phase: 'final_5', isFinal: true }
        ],

        clampMinute(minute) {
            const n = Number(minute);
            if (!Number.isFinite(n) || n < 1) return null;
            return Math.min(Math.max(Math.floor(n), 1), this.OFFICIAL_MATCH_MINUTES);
        },

        getWindow(minute) {
            const m = this.clampMinute(minute);
            if (!m) {
                return {
                    index: 0,
                    from: 0,
                    to: 0,
                    label: '0',
                    generationMinutes: 0,
                    realMinutes: 0,
                    phase: 'unknown',
                    next: null
                };
            }

            const current = this.GENERATION_WINDOWS.find(w => m >= w.from && m <= w.to) || this.GENERATION_WINDOWS[this.GENERATION_WINDOWS.length - 1];
            const next = this.GENERATION_WINDOWS.find(w => w.index === current.index + 1) || null;

            return Object.assign({}, current, {
                next: next ? Object.assign({}, next) : null,
                effectiveMinute: m,
                realMinuteEstimate: Number((m / this.GAME_MINUTES_PER_REAL_MINUTE).toFixed(2)),
                realMatchDurationMinutes: this.REAL_MATCH_MINUTES,
                officialMatchMinutes: this.OFFICIAL_MATCH_MINUTES
            });
        },

        getTargetWindowAfterChange(minute) {
            // #405 F5 (C1): a tactics change shifts the nearest 5-minute segment,
            // so the corrected application target is the next segment boundary.
            // Legacy GENERATION_WINDOWS fields keep their analytical values (the
            // freeze/effect consumers compare against snapshot.generationWindow
            // indices); the corrected target is carried additively in segment*.
            const current = this.getWindow(minute);
            const legacy = current.next || current;
            const segment = this.getSegment(minute);
            const nextSegment = segment.next || segment;
            return Object.assign({}, legacy, {
                segmentIndex: nextSegment.index,
                segmentFrom: nextSegment.from,
                segmentTo: nextSegment.to,
                segmentLabel: nextSegment.label,
                segmentPhase: nextSegment.phase,
                segmentIsStoppage: nextSegment.isStoppage
            });
        },

        // #405 F5 (C1): 5-minute segment identity. Unknown minute → 0 (unknown),
        // stoppage minutes 91+ clamp into segment 19 (91-95).
        getSegmentIndex(minute) {
            const n = Number(minute);
            if (!Number.isFinite(n) || n < 1) return 0;
            return Math.min(Math.max(Math.ceil(Math.floor(n) / this.SEGMENT_MINUTES), 1), this.SEGMENT_COUNT);
        },

        getSegment(minute) {
            const index = this.getSegmentIndex(minute);
            if (!index) {
                return { index: 0, from: 0, to: 0, label: '0', minutes: this.SEGMENT_MINUTES, phase: 'unknown', isStoppage: false, next: null };
            }
            const next = index < this.SEGMENT_COUNT ? this.buildSegment(index + 1) : null;
            return Object.assign(this.buildSegment(index), { next });
        },

        buildSegment(index) {
            const from = (index - 1) * this.SEGMENT_MINUTES + 1;
            const to = index * this.SEGMENT_MINUTES;
            const isStoppage = index === this.SEGMENT_COUNT;
            const pad = value => String(value).padStart(2, '0');
            return {
                index,
                from,
                to,
                label: `${pad(from)}-${pad(to)}`,
                minutes: this.SEGMENT_MINUTES,
                phase: isStoppage ? 'stoppage' : index <= 9 ? 'first_half' : 'second_half',
                isStoppage
            };
        },

        getLegacyTenMinuteBucket(minute) {
            if (!minute || minute < 1) return '0';
            const start = Math.floor((minute - 1) / 10) * 10 + 1;
            return `${start}-${Math.min(start + 9, this.OFFICIAL_MATCH_MINUTES)}`;
        }
    };

    const MatchStateParser = {
        getGameId() {
            return new URLSearchParams(location.search).get('id');
        },

        // Markerless live pages render the clock in `.current_minute` (e.g. "63")
        // with no textual status markers. Only a trimmed, complete decimal integer
        // in 1..120 is a real clock; anything else means "no clock".
        readDomClockMinute() {
            const element = document.querySelector('.current_minute');
            if (!element) return null;
            const text = String(element.textContent ?? '').trim();
            if (!/^\d{1,3}$/.test(text)) return null;
            const minute = Number(text);
            return minute >= 1 && minute <= 120 ? minute : null;
        },

        getStatus() {
            const text = (document.body.innerText || '').toLowerCase();

            if (/матч\s+окончен|финальный\s+свисток|звучит\s+финальный\s+свисток|игра\s+окончена/i.test(text)) return 'finished';
            if (/ид[её]т\s+'?\d{1,3}(?:\+\d{1,2})?\s*мин/i.test(text)) return 'live';
            if (/перерыв|между\s+таймами|первый\s+тайм\s+заверш|команды\s+ушли\s+на\s+перерыв/i.test(text)) return 'halftime';
            if (this.readDomClockMinute() != null) return 'live';

            return 'unknown';
        },

        isActiveLiveStatus(status) {
            return status === 'live' || status === 'halftime' || status === 'unknown';
        },

        // #483: shared clock semantics for the DOM text path and the
        // desktop-JSON observation path. `baseMinute` must be a finite integer
        // >= 1; `stoppageMinute` is optional non-negative integer (0 = none).
        // Invalid input yields the degenerate "no clock" record (never throws).
        minuteInfoFromParts(baseMinute, stoppageMinute = 0) {
            const base = Number(baseMinute);
            if (!Number.isFinite(base) || !Number.isInteger(base) || base < 1) {
                return {
                    rawMinute: null,
                    baseMinute: null,
                    stoppageMinute: 0,
                    effectiveMinute: null,
                    isStoppage: false
                };
            }

            const stopRaw = Number(stoppageMinute);
            const stoppage = Number.isFinite(stopRaw) && stopRaw > 0 ? Math.floor(stopRaw) : 0;
            const rawMinute = stoppage ? `${base}+${stoppage}` : String(base);
            const effectiveMinute = MatchTimingModel.clampMinute(base);

            return {
                rawMinute,
                baseMinute: base,
                stoppageMinute: stoppage,
                effectiveMinute,
                isStoppage: stoppage > 0 || base > MatchTimingModel.OFFICIAL_MATCH_MINUTES
            };
        },

        readMinuteInfo() {
            const text = document.body.innerText || '';
            const m = text.match(/ид[её]т\s+'?(\d{1,3})(?:\+(\d{1,2}))?\s*мин/i);
            if (m) return this.minuteInfoFromParts(Number(m[1]), m[2] ? Number(m[2]) : 0);

            const domMinute = this.readDomClockMinute();
            if (domMinute != null) return this.minuteInfoFromParts(domMinute);

            return this.minuteInfoFromParts(null);
        },

        readMinute() {
            return this.readMinuteInfo().effectiveMinute;
        },

        getBucket(minute) {
            return MatchTimingModel.getWindow(minute).label;
        },

        getGenerationWindow(minute) {
            return MatchTimingModel.getWindow(minute);
        },

        getLegacyTenMinuteBucket(minute) {
            return MatchTimingModel.getLegacyTenMinuteBucket(minute);
        },

        readScore() {
            const parseScoreValue = value => {
                const text = String(value ?? '').trim();
                if (!/^\d{1,2}$/.test(text)) return null;
                const parsed = Number(text);
                return Number.isFinite(parsed) ? parsed : null;
            };

            const parseScorePair = value => {
                const text = String(value ?? '').trim();
                const match = text.match(/^(\d{1,2})\s*[-:–—]\s*(\d{1,2})$/);
                if (!match) return null;
                const home = parseScoreValue(match[1]);
                const away = parseScoreValue(match[2]);
                return home != null && away != null ? { home, away } : null;
            };

            const board = document.querySelector('.score_board');
            if (board) {
                const legacyCells = [...board.querySelectorAll('.indarkbig div')];
                if (legacyCells.length >= 2) {
                    const home = parseScoreValue(legacyCells[0].textContent);
                    const away = parseScoreValue(legacyCells[1].textContent);
                    if (home != null && away != null) return { home, away };
                }

                const scoreRoot = board.querySelector('.indarkbig') || board;
                const childScores = [...scoreRoot.children]
                    .map(node => parseScoreValue(node.textContent))
                    .filter(value => value != null);
                if (childScores.length === 2) {
                    return { home: childScores[0], away: childScores[1] };
                }

                const textPair = parseScorePair(scoreRoot.textContent);
                if (textPair) return textPair;

                const textScores = String(scoreRoot.textContent || '').match(/\b\d{1,2}\b/g) || [];
                if (textScores.length === 2) {
                    return { home: Number(textScores[0]), away: Number(textScores[1]) };
                }
            }

            // FM2026 "g3" layout (issue #311) renders the finished score in a
            // .g3-score block whose .indarkbig children are e.g. "3", ":" and "0".
            // Only return when exactly two numeric children resolve; if the score
            // has not been populated yet (0 or 1 numeric nodes), fall through to
            // the fail-closed .fm-score fallback below.
            const g3 = document.querySelector('.g3-score');
            if (g3) {
                const g3Scores = [...g3.querySelectorAll('.indarkbig')]
                    .map(node => parseScoreValue(node.textContent))
                    .filter(value => value != null);
                if (g3Scores.length === 2) {
                    return { home: g3Scores[0], away: g3Scores[1] };
                }
            }

            // FM2026 host markup uses compact .fm-score nodes (for example "1-0").
            // Keep this fallback inside the match surface and fail closed if more than
            // one score-looking node is present.
            const fmScores = [...document.querySelectorAll('.match_content .fm-score')]
                .map(node => parseScorePair(node.textContent))
                .filter(Boolean);
            return fmScores.length === 1 ? fmScores[0] : null;
        }
    };

    // ============================================================
