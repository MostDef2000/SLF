// Active Tactical Preset Registry
// ============================================================
// Canonical source of truth for the generator 5.61 tactical suite v12.
// v12 adds Flick_LeadPressHold_v12 (#361): a pressing lead option for holding a
// one-goal lead against an opponent pressing above plan. v11 guarantees stand:
// Compact_Counter_def3 stays retired (v8), all implicit preset fallbacks stay
// eliminated — production decisions either pick an active preset or hold current
// tactics (fallbackPolicy '5.61-tactical-suite-v12-hold-current').
// Its original controls are intentionally NOT retuned and are retained
// module-local (HISTORICAL_COMPACT_COUNTER) for compatibility/audit only.

(function activeTacticalPresetRegistry() {
    'use strict';

    const SUITE_VERSION='slf_tactic_suite_561_v12';
    const RECOMMENDATION_SCHEMA='slf_rule_decision_v11_tactical_suite';
    const DEFAULT_RISK_APPETITE='standard';
    const ACTIVE_PRESET_NAMES=["Emery_BalancedBase_v11","Mourinho_CleanCounter_v11","Guardiola_PressEscape_v11","Arteta_SafePossession_v11","Guardiola_PressCooldown_v11","Guardiola_ControlledPush_v11","Guardiola_PositionalSiege_v11","Conte_WideChannels_v11","Klopp_LateGegenpress_v11","Simeone_CompactLead_v11","Simeone_EmergencyBlock_v11","Allegri_LeadOutlet_v11","Flick_LeadPressHold_v12"];
    const V8_RETIRED_PRESET_NAMES=["Compact_Counter_def3","Bielsa_ChaosPress_att5"];
    // Legacy aliases resolve persisted v10 references without rewriting recorded matches.
    // They never enter the active preset library or dropdown.
    const LEGACY_PRESET_ALIASES={"Emery_BalancedControl4231_neutr":"Emery_BalancedBase_v11","Mourinho_CompactCounter4411_neutr":"Mourinho_CleanCounter_v11","Pep_BoxControl_bal2":"Guardiola_PressEscape_v11","Arteta_Control433_bal3":"Arteta_SafePossession_v11","Pep_PressCooldown_bal2":"Guardiola_PressCooldown_v11","Pep_ControlledPush_att3":"Guardiola_ControlledPush_v11","Pep_TwoThreeFive_att3":"Guardiola_PositionalSiege_v11","Conte_WingbackWidth_bal4":"Conte_WideChannels_v11","Klopp_Gegenpress_att4":"Klopp_LateGegenpress_v11","Simeone_Compact442_def4":"Simeone_CompactLead_v11","Simeone_LowBlock_def5":"Simeone_EmergencyBlock_v11","Allegri_LeadManagement4141_def1":"Allegri_LeadOutlet_v11","MidBlock_Control4231_neutr":"Emery_BalancedBase_v11","MidBlock_Counter4411_neutr":"Mourinho_CleanCounter_v11","Lead_Outlet4141_def1":"Allegri_LeadOutlet_v11"};
    const resolvePresetId=name=>typeof name==='string'?(LEGACY_PRESET_ALIASES[name]||name):name;

    const REMOVED_PRESET_NAMES=[
        ...V8_RETIRED_PRESET_NAMES,
        ...Object.keys(LEGACY_PRESET_ALIASES),
        'Mourinho_WeakSide_def3','Henta_Hold_def3','Pep_StandardControl_bal3','Xabi_VerticalBox_att3','Xabi_BoxMidfield_bal3',
        'DeZerbi_BaitPress_bal3','DeZerbi_Release_att4','Klopp_WideTrap_att4','Henta_LeftTrap_att3','Henta_RightTrap_att3',
        'Henta_WideTrap_att3','Henta_CounterTrap_att4','Henta_CentralTrap_att3','Nagelsmann_WidePress_att4'
    ];
    const ACTIVE=new Set(['standard',...ACTIVE_PRESET_NAMES]);

    const PRESETS={"Emery_BalancedBase_v11":{"def_line":"2","press_line":"2","def_width":"2","press_intense":"2","build_type":"2","build_temp":"2","build_long":"2","build_fast":"2","style":"3","pass_risk":"2","dribble":"2","cross":"2","corner":"1","shot":"2","priority":[]},"Mourinho_CleanCounter_v11":{"def_line":"2","press_line":"2","def_width":"2","press_intense":"2","build_type":"1","build_temp":"3","build_long":"2","build_fast":"2","style":"3","pass_risk":"2","dribble":"2","cross":"2","corner":"1","shot":"2","priority":[]},"Guardiola_PressEscape_v11":{"def_line":"2","press_line":"2","def_width":"2","press_intense":"2","build_type":"2","build_temp":"1","build_long":"1","build_fast":"2","style":"3","pass_risk":"2","dribble":"1","cross":"1","corner":"1","shot":"2","priority":[]},"Arteta_SafePossession_v11":{"def_line":"2","press_line":"2","def_width":"2","press_intense":"2","build_type":"2","build_temp":"2","build_long":"1","build_fast":"2","style":"3","pass_risk":"2","dribble":"2","cross":"2","corner":"1","shot":"2","priority":[]},"Guardiola_PressCooldown_v11":{"def_line":"1","press_line":"2","def_width":"2","press_intense":"1","build_type":"1","build_temp":"2","build_long":"2","build_fast":"2","style":"2","pass_risk":"1","dribble":"1","cross":"1","corner":"1","shot":"1","priority":[]},"Guardiola_ControlledPush_v11":{"def_line":"2","press_line":"3","def_width":"2","press_intense":"3","build_type":"2","build_temp":"3","build_long":"2","build_fast":"3","style":"4","pass_risk":"3","dribble":"3","cross":"2","corner":"1","shot":"3","priority":[]},"Guardiola_PositionalSiege_v11":{"def_line":"3","press_line":"3","def_width":"3","press_intense":"4","build_type":"2","build_temp":"2","build_long":"2","build_fast":"3","style":"5","pass_risk":"4","dribble":"3","cross":"3","corner":"1","shot":"3","priority":[]},"Conte_WideChannels_v11":{"def_line":"2","press_line":"2","def_width":"3","press_intense":"3","build_type":"3","build_temp":"2","build_long":"2","build_fast":"3","style":"4","pass_risk":"3","dribble":"3","cross":"3","corner":"1","shot":"2","priority":["left","right"]},"Klopp_LateGegenpress_v11":{"def_line":"3","press_line":"3","def_width":"2","press_intense":"4","build_type":"3","build_temp":"3","build_long":"2","build_fast":"3","style":"4","pass_risk":"3","dribble":"3","cross":"3","corner":"1","shot":"3","priority":[]},"Simeone_CompactLead_v11":{"def_line":"1","press_line":"2","def_width":"1","press_intense":"2","build_type":"1","build_temp":"2","build_long":"2","build_fast":"2","style":"2","pass_risk":"2","dribble":"1","cross":"2","corner":"1","shot":"1","priority":[]},"Simeone_EmergencyBlock_v11":{"def_line":"1","press_line":"1","def_width":"1","press_intense":"1","build_type":"1","build_temp":"1","build_long":"2","build_fast":"1","style":"1","pass_risk":"1","dribble":"1","cross":"1","corner":"1","shot":"1","priority":[]},"Allegri_LeadOutlet_v11":{"def_line":"2","press_line":"2","def_width":"2","press_intense":"1","build_type":"2","build_temp":"2","build_long":"2","build_fast":"2","style":"2","pass_risk":"1","dribble":"1","cross":"2","corner":"1","shot":"1","priority":[]},"Flick_LeadPressHold_v12":{"def_line":"2","press_line":"2","def_width":"2","press_intense":"3","build_type":"2","build_temp":"1","build_long":"2","build_fast":"2","style":"3","pass_risk":"2","dribble":"2","cross":"2","corner":"1","shot":"2","priority":[]}};
    const LABELS={"standard":"Стандартная 4-2-3-1_att1","Emery_BalancedBase_v11":"Unai Emery — Balanced Base","Mourinho_CleanCounter_v11":"José Mourinho — Clean Counter","Guardiola_PressEscape_v11":"Pep Guardiola — Press Escape","Arteta_SafePossession_v11":"Mikel Arteta — Safe Possession [manual only]","Guardiola_PressCooldown_v11":"Pep Guardiola — Press Cooldown","Guardiola_ControlledPush_v11":"Pep Guardiola — Controlled Push","Guardiola_PositionalSiege_v11":"Pep Guardiola — Positional Siege","Conte_WideChannels_v11":"Antonio Conte — Wide Channels","Klopp_LateGegenpress_v11":"Jürgen Klopp — Late Gegenpress","Simeone_CompactLead_v11":"Diego Simeone — Compact Lead","Simeone_EmergencyBlock_v11":"Diego Simeone — Emergency Block","Allegri_LeadOutlet_v11":"Massimiliano Allegri — Lead Outlet","Flick_LeadPressHold_v12":"Hansi Flick — Lead Press Hold"};
    const FIXED_FORMATION_PROFILE={"id":"fixed_4231_cd1_cd3_rw_or_rm","canonicalPositions":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"rightWingAlternatives":["rw","rm"],"formationVariants":{"rw":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"rm":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rm","st2"]},"rightWingLock":"user_pre_match_selection","presetSwitchChangesFormation":false,"preMatchConfirmationRequired":false};
    const FORMATIONS={"Emery_BalancedBase_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Mourinho_CleanCounter_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Guardiola_PressEscape_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Arteta_SafePossession_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Guardiola_PressCooldown_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Guardiola_ControlledPush_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Guardiola_PositionalSiege_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Conte_WideChannels_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Klopp_LateGegenpress_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Simeone_CompactLead_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Simeone_EmergencyBlock_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Allegri_LeadOutlet_v11":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"],"Flick_LeadPressHold_v12":["gk","ld","cd1","cd3","rd","dm2","cm2","lw","am1","rw","st2"]};
    // Named-trainer invariant (#361): every preset in the RECOMMENDATION set
    // (ACTIVE_PRESET_NAMES) carries a real trainer. The base 'standard' entry
    // deliberately keeps trainer '' — it is a UI-only baseline: it is NOT in
    // ACTIVE_PRESET_NAMES, so the direction policy never recommends it
    // (verified in tests/test-tactic-suite-v12-lead-press-hold.mjs). Assign a
    // real trainer only if 'standard' ever joins the recommendation set.
    const DISPLAY_META={"standard":{"trainer":"","formation":"4-2-3-1","style":"4","suffix":"_att1"},"Emery_BalancedBase_v11":{"trainer":"Emery","formation":"Fixed 4-2-3-1 (RW/RM)","style":"3","suffix":"_neutr"},"Mourinho_CleanCounter_v11":{"trainer":"Mourinho","formation":"Fixed 4-2-3-1 (RW/RM)","style":"3","suffix":"_neutr"},"Guardiola_PressEscape_v11":{"trainer":"Guardiola","formation":"Fixed 4-2-3-1 (RW/RM)","style":"3","suffix":"_neutr"},"Arteta_SafePossession_v11":{"trainer":"Arteta","formation":"Fixed 4-2-3-1 (RW/RM)","style":"3","suffix":"_neutr"},"Guardiola_PressCooldown_v11":{"trainer":"Guardiola","formation":"Fixed 4-2-3-1 (RW/RM)","style":"2","suffix":"_def1"},"Guardiola_ControlledPush_v11":{"trainer":"Guardiola","formation":"Fixed 4-2-3-1 (RW/RM)","style":"4","suffix":"_att1"},"Guardiola_PositionalSiege_v11":{"trainer":"Guardiola","formation":"Fixed 4-2-3-1 (RW/RM)","style":"5","suffix":"_att2"},"Conte_WideChannels_v11":{"trainer":"Conte","formation":"Fixed 4-2-3-1 (RW/RM)","style":"4","suffix":"_att1"},"Klopp_LateGegenpress_v11":{"trainer":"Klopp","formation":"Fixed 4-2-3-1 (RW/RM)","style":"4","suffix":"_att1"},"Simeone_CompactLead_v11":{"trainer":"Simeone","formation":"Fixed 4-2-3-1 (RW/RM)","style":"2","suffix":"_def1"},"Simeone_EmergencyBlock_v11":{"trainer":"Simeone","formation":"Fixed 4-2-3-1 (RW/RM)","style":"1","suffix":"_def2"},"Allegri_LeadOutlet_v11":{"trainer":"Allegri","formation":"Fixed 4-2-3-1 (RW/RM)","style":"2","suffix":"_def1"},"Flick_LeadPressHold_v12":{"trainer":"Flick","formation":"Fixed 4-2-3-1 (RW/RM)","style":"3","suffix":"_neutr"}};
    const STYLE_GROUPS=[{style:'5',label:'Атака+ · _att2',suffix:'_att2'},{style:'4',label:'Атака · _att1',suffix:'_att1'},{style:'3',label:'Обычный · _neutr',suffix:'_neutr'},{style:'2',label:'Защита · _def1',suffix:'_def1'},{style:'1',label:'Защ+ · _def2',suffix:'_def2'}];
    const DISPLAY_ORDER=Object.keys(DISPLAY_META).sort((a,b)=>Number(DISPLAY_META[b].style)-Number(DISPLAY_META[a].style)||(a==='standard'?-1:b==='standard'?1:String(DISPLAY_META[a].trainer).localeCompare(String(DISPLAY_META[b].trainer),'en')||String(LABELS[a]).localeCompare(String(LABELS[b]),'en')));
    const META={"Emery_BalancedBase_v11":{"group":"balance","rank":3,"role":"default_start","title":"Unai Emery — Balanced Base","idea":"Плавное продвижение с сохранением структуры","use":"Старт матча при отсутствии выраженного тактического кризиса","risk":"Сила этого варианта пока не доказана матчами"},"Mourinho_CleanCounter_v11":{"group":"balance","rank":3,"role":"pressure_counter","title":"José Mourinho — Clean Counter","idea":"Компактная контратака через свободный первый пас","use":"Подтверждённый выход из давления","risk":"Не применять, если первый пас перекрыт"},"Guardiola_PressEscape_v11":{"group":"balance","rank":2,"role":"pressure_escape","title":"Pep Guardiola — Press Escape","idea":"Короткий выход из прессинга","use":"Давление соперника без чистого контрвыхода","risk":"Может снижать темп продвижения"},"Arteta_SafePossession_v11":{"group":"balance","rank":1,"role":"possession_control","title":"Mikel Arteta — Safe Possession [manual only]","idea":"Низкорисковая циркуляция без перестроения игроков","use":"Только ручная диагностика","risk":"Не рекомендовать автоматически: три отрицательных матча"},"Guardiola_PressCooldown_v11":{"group":"defensive","rank":2,"role":"press_cooldown","title":"Pep Guardiola — Press Cooldown","idea":"Снизить энергозатраты прессинга","use":"Усталость без необходимости срочно догонять","risk":"Не для позднего отставания"},"Guardiola_ControlledPush_v11":{"group":"attack","rank":3,"role":"controlled_chase","title":"Pep Guardiola — Controlled Push","idea":"Умеренное наращивание атак без смены состава","use":"Нужен гол, но нет оснований для all-in","risk":"Возможен рост потерь"},"Guardiola_PositionalSiege_v11":{"group":"attack","rank":4,"role":"positional_siege","title":"Pep Guardiola — Positional Siege","idea":"Позиционный дожим на прежней четвёрке защитников","use":"Поздний дожим без угрозы контратак","risk":"Высокий риск переходов соперника"},"Conte_WideChannels_v11":{"group":"balance","rank":4,"role":"width_attack","title":"Antonio Conte — Wide Channels","idea":"Атаки через LW и RW/RM при прежней линии обороны","use":"Центр закрыт, фланги качественны","risk":"Пустые подачи/контратаки"},"Klopp_LateGegenpress_v11":{"group":"attack","rank":4,"role":"late_high_pressure","title":"Jürgen Klopp — Late Gegenpress","idea":"Краткий всплеск прессинга без смены схемы","use":"Позднее отставание при хорошей физике","risk":"Усталость и потери"},"Simeone_CompactLead_v11":{"group":"defensive","rank":4,"role":"protect_lead","title":"Diego Simeone — Compact Lead","idea":"Закрыть пространство, сохранить прежние 11 позиций","use":"Позднее преимущество без срочной осады","risk":"При чрезмерной пассивности возможен навал"},"Simeone_EmergencyBlock_v11":{"group":"defensive","rank":5,"role":"emergency_lock","title":"Diego Simeone — Emergency Block","idea":"Временный низкий блок без перестановок","use":"Экстренное давление, следующий отрезок пересмотреть","risk":"Нельзя держать без пересмотра"},"Allegri_LeadOutlet_v11":{"group":"defensive","rank":3,"role":"protect_lead_with_outlet","title":"Massimiliano Allegri — Lead Outlet","idea":"Удержание с безопасным выходом первым пасом","use":"Позднее преимущество при доступном выходе","risk":"Без первого паса лучше компактная защита"},"Flick_LeadPressHold_v12":{"group":"defensive","rank":3,"role":"lead_press_hold","title":"Hansi Flick — Lead Press Hold","idea":"Удержание преимущества активным прессингом вместо пассивного блока","use":"Преимущество в один гол против прессинга выше плана, окно 60–85 минут","risk":"Дорогой прессинг: не применять при усталости, браке или угрозе переходов"}};
    // C324/C379 (#405 F7) / #491: high press (press_intense>=3) needs 1–3 ПИ
    // roles, and with a CD pair the ПИ role on a CD does not work. This note is
    // NOT appended unconditionally to every preset's use text. It is exposed
    // only for an explicitly foreign (non-owner) target via the contextual
    // useText accessor below — NOT a hard veto, NOT an entry-condition change;
    // PRESETS numeric vectors are untouched.
    const HIGH_PRESS_ROLE_NOTE='Для высокого прессинга назначьте 1–3 ПИ; при паре CD роль ПИ у CD не работает (C324, C379)';
    // #491 ownership predicate, read from the REQUEST snapshot. Protected means:
    // own team, missing identity, or a contradiction. Foreign behaviour is
    // allowed only for an explicit foreign ownership whose resolved target is
    // NOT one of the owner's seven CONFIG.MY_TEAMS ids. The seven ids live in
    // config.js; no second team list is introduced here.
    const ownTeamIds=()=>{try{return (typeof CONFIG!=='undefined'&&CONFIG&&CONFIG.MY_TEAMS)?Object.values(CONFIG.MY_TEAMS).map(Number).filter(Number.isFinite):null;}catch(_){return null;}};
    // #491 hardening: a resolved target id must be an explicit finite positive
    // number or a plain decimal digit string. Coercion is deliberately NOT used
    // here — Number(true)===1 and Number('0x10')===16 would otherwise turn a
    // non-identity into a "resolved" foreign id.
    const resolveTargetId=raw=>{
        if(typeof raw==='number')return raw;
        if(typeof raw==='string'&&/^\d+$/.test(raw))return Number(raw);
        return NaN;
    };
    const isProtectedOwnership=snapshot=>{
        if(!snapshot||typeof snapshot!=='object')return true;
        if(snapshot.matchOwnership!=='foreign')return true;
        const target=resolveTargetId(snapshot.myTeam);
        if(!Number.isFinite(target)||target<=0)return true;
        const own=ownTeamIds();
        if(!own||!own.length)return true;    // no provable own list -> protected (empty MY_TEAMS is unavailable, not "no own ids")
        if(own.includes(target))return true; // known own ID always protected
        return false;                        // explicit foreign + resolved non-owner
    };
    // Single contextual «use» accessor (#491): base text by default; the
    // high-press ПИ note is appended only for a high-press preset AND a
    // positively identified foreign target. Shared by the deterministic
    // recommendation reason and the LLM preset catalog so both agree.
    const useTextFor=(name,snapshot)=>{
        const meta=META[name];
        const base=meta&&typeof meta.use==='string'?meta.use:'';
        const highPress=Number(PRESETS[name]&&PRESETS[name].press_intense)>=3;
        if(highPress&&!isProtectedOwnership(snapshot))return base?`${base}. ${HIGH_PRESS_ROLE_NOTE}`:HIGH_PRESS_ROLE_NOTE;
        return base;
    };
    const TRAITS={"Emery_BalancedBase_v11":{"requires":[],"avoids":["late_emergency_chase","transition_crisis"],"attackLanes":["center","left","right"],"build":"fixed_lineup_patient_progression","tempo":"medium","press":"low","risk":"low"},"Mourinho_CleanCounter_v11":{"requires":["confirmed_counter_exit"],"avoids":["counter_exit_blocked","press_fatigue","high_bad_actions"],"attackLanes":["left","right","center"],"build":"confirmed_counter_outlet","tempo":"medium_high","press":"low","risk":"medium"},"Guardiola_PressEscape_v11":{"requires":["pressure_without_counter_exit"],"avoids":["urgent_chase"],"attackLanes":["center"],"build":"press_resistant_control","tempo":"low","press":"low","risk":"low"},"Arteta_SafePossession_v11":{"requires":["manual_selection_only"],"avoids":["late_emergency_chase"],"attackLanes":["center","left","right"],"build":"structural_control","tempo":"medium","press":"medium","risk":"medium"},"Guardiola_PressCooldown_v11":{"requires":["press_fatigue"],"avoids":["late_emergency_chase"],"attackLanes":["center","right"],"build":"cooldown_outlet","tempo":"low","press":"very_low","risk":"low"},"Guardiola_ControlledPush_v11":{"requires":["need_goal_or_attack_need"],"avoids":["very_high_bad_actions"],"attackLanes":["center","left","right"],"build":"controlled_push","tempo":"high","press":"medium","risk":"medium_high"},"Guardiola_PositionalSiege_v11":{"requires":["attacking_momentum","transition_control"],"avoids":["transition_threat","press_fatigue"],"attackLanes":["center","left","right"],"build":"fixed_back_four_positional_siege","tempo":"high","press":"high","risk":"very_high"},"Conte_WideChannels_v11":{"requires":["wide_quality","center_closed"],"avoids":["own_crosses_bad","opponent_crosses_dangerous"],"attackLanes":["left","right"],"build":"fixed_lineup_wide_channels","tempo":"medium_high","press":"medium","risk":"high"},"Klopp_LateGegenpress_v11":{"requires":["late_need_goal","fitness"],"avoids":["press_fatigue","high_bad_actions","transition_threat"],"attackLanes":["center","left","right"],"build":"gegenpress_424","tempo":"very_high","press":"very_high","risk":"very_high"},"Simeone_CompactLead_v11":{"requires":["protect_lead"],"avoids":["urgent_chase"],"attackLanes":["left","right"],"build":"compact442","tempo":"low","press":"low","risk":"low"},"Simeone_EmergencyBlock_v11":{"requires":["mandatory_reassessment_next_window"],"avoids":["permanent_losing_state"],"attackLanes":[],"build":"temporary_emergency_lock","tempo":"very_low","press":"very_low","risk":"very_low"},"Allegri_LeadOutlet_v11":{"requires":["protect_lead","safe_first_pass"],"avoids":["urgent_chase"],"attackLanes":["left","right","center"],"build":"safe_lead_outlet","tempo":"low","press":"very_low","risk":"low"},"Flick_LeadPressHold_v12":{"requires":["lead_one_goal","opponent_press_vector_high"],"avoids":["transition_threat","high_bad_actions"],"attackLanes":["center","left","right"],"build":"lead_press_hold_4231","tempo":"high","press":"high","risk":"medium_high"}};
    const ROLE_CONTRACTS={"Emery_BalancedBase_v11":{"presetId":"Emery_BalancedBase_v11","role":"default_start","primarySituation":"default_start","allowedSituations":["default_start"],"entryConditions":["balanced_opposition","same_fixed_lineup"],"exitConditions":[],"hardVetoes":[],"riskClass":"low","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Mourinho_CleanCounter_v11":{"presetId":"Mourinho_CleanCounter_v11","role":"pressure_counter","primarySituation":"pressure_counter","allowedSituations":["pressure_counter","pressure_escape"],"entryConditions":["confirmed_counter_exit","только подтверждённый чистый контрвыход"],"exitConditions":[],"hardVetoes":["подтверждённый чистый выход","нет блокировки первого паса"],"riskClass":"medium","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Guardiola_PressEscape_v11":{"presetId":"Guardiola_PressEscape_v11","role":"pressure_escape","primarySituation":"pressure_escape","allowedSituations":["pressure_escape"],"entryConditions":["pressure_without_counter_exit","давление без открытого контрвыхода"],"exitConditions":[],"hardVetoes":[],"riskClass":"low","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Arteta_SafePossession_v11":{"presetId":"Arteta_SafePossession_v11","role":"possession_control","primarySituation":"possession_control","allowedSituations":["possession_control"],"entryConditions":["manual_only","underperforming_in_three_user_matches"],"exitConditions":[],"hardVetoes":["manual_only_diagnostic"],"riskClass":"low","fallbackEligible":false,"manualOnly":true,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Guardiola_PressCooldown_v11":{"presetId":"Guardiola_PressCooldown_v11","role":"press_cooldown","primarySituation":"press_cooldown","allowedSituations":["press_cooldown","pressure_escape","default_start"],"entryConditions":["press_fatigue","усталость/рост брака"],"exitConditions":[],"hardVetoes":[],"riskClass":"low","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Guardiola_ControlledPush_v11":{"presetId":"Guardiola_ControlledPush_v11","role":"controlled_chase","primarySituation":"controlled_chase","allowedSituations":["controlled_chase","positional_siege","default_start"],"entryConditions":["need_goal_or_attack_need","нужен гол без экстренного all-in"],"exitConditions":[],"hardVetoes":[],"riskClass":"medium_high","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Guardiola_PositionalSiege_v11":{"presetId":"Guardiola_PositionalSiege_v11","role":"positional_siege","primarySituation":"positional_siege","allowedSituations":["positional_siege","controlled_chase","late_high_pressure"],"entryConditions":["attacking_momentum","transition_control","моментум при контроле переходов"],"exitConditions":[],"hardVetoes":["запрещено при угрозе переходов и усталости"],"riskClass":"very_high","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Conte_WideChannels_v11":{"presetId":"Conte_WideChannels_v11","role":"width_attack","primarySituation":"width_attack","allowedSituations":["width_attack","positional_siege"],"entryConditions":["wide_quality","center_closed","закрытый центр, качественные фланги"],"exitConditions":[],"hardVetoes":[],"riskClass":"high","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Klopp_LateGegenpress_v11":{"presetId":"Klopp_LateGegenpress_v11","role":"late_high_pressure","primarySituation":"late_high_pressure","allowedSituations":["late_high_pressure","positional_siege"],"entryConditions":["late_need_goal","fitness","позднее отставание и хорошая физика"],"exitConditions":[],"hardVetoes":["только поздняя погоня","физика должна быть достаточна"],"riskClass":"very_high","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Simeone_CompactLead_v11":{"presetId":"Simeone_CompactLead_v11","role":"protect_lead","primarySituation":"protect_lead","allowedSituations":["protect_lead","emergency_lock","default_start"],"entryConditions":["protect_lead","небольшое преимущество без осады"],"exitConditions":[],"hardVetoes":[],"riskClass":"low","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Simeone_EmergencyBlock_v11":{"presetId":"Simeone_EmergencyBlock_v11","role":"emergency_lock","primarySituation":"emergency_lock","allowedSituations":["emergency_lock","protect_lead"],"entryConditions":["mandatory_reassessment_next_window","экстренная осада при отсутствии выхода"],"exitConditions":[],"hardVetoes":["только временная экстренная оборона"],"riskClass":"very_low","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Allegri_LeadOutlet_v11":{"presetId":"Allegri_LeadOutlet_v11","role":"protect_lead_with_outlet","primarySituation":"protect_lead_with_outlet","allowedSituations":["protect_lead_with_outlet","protect_lead","default_start"],"entryConditions":["protect_lead","safe_first_pass","преимущество и доступен первый пас"],"exitConditions":[],"hardVetoes":[],"riskClass":"low","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"},"Flick_LeadPressHold_v12":{"presetId":"Flick_LeadPressHold_v12","role":"lead_press_hold","primarySituation":"lead_press_hold","allowedSituations":["lead_press_hold","protect_lead"],"entryConditions":["lead_one_goal","opponent_press_vector_high","преимущество в один гол против прессинга выше плана"],"exitConditions":[],"hardVetoes":["вне окна 60–85 минут при преимуществе","вектор прессинга соперника ниже +20%"],"riskClass":"medium_high","fallbackEligible":false,"manualOnly":false,"fixedLineupProfileId":"fixed_4231_cd1_cd3_rw_or_rm"}};
    // Issue #477 — documented canon crosswalk between the 13 active coach
    // presets and the 12 manual rows. Identity is never vector proximity:
    // only an entry with exact:true realizes the row's six attack settings
    // for its declared variant and may therefore back an actionable switch.
    // Emery realizes row 1 exactly (controls 2 2 2 2 3, priority []); every
    // other entry is an explicitly non-exact association (or an SLF addition)
    // and can never authorize a switch. Rows with no association (2, 3, 9,
    // 10) and row 4/6 variants have no exact preset realization at all.
    const CANON_MAPPINGS={
        Emery_BalancedBase_v11:{row:1,variant:'default',exact:true,note:'Контроли 2 2 2 2 3 и приоритет [] совпадают со строкой 1 точно.'},
        Mourinho_CleanCounter_v11:{row:7,variant:null,exact:false,note:'Контрвыход через свободный первый пас — ассоциация со строкой 7; вектор не совпадает.'},
        Guardiola_PressEscape_v11:{row:6,variant:null,exact:false,note:'Выход из прессинга — ассоциация со строкой 6; вариант зависит от относительной силы XI.'},
        Arteta_SafePossession_v11:{row:11,variant:null,exact:false,note:'Схема контроля — ассоциация со строкой 11; manual-only, автоматический switch запрещён.'},
        Guardiola_PressCooldown_v11:{row:null,variant:null,exact:false,addition:'press_cooldown',note:'SLF-дополнение press_cooldown, не строка шпаргалки (R4).'},
        Guardiola_ControlledPush_v11:{row:4,variant:null,exact:false,note:'Дожим при потребности в голе — ассоциация со строкой 4; фланг не выбран.'},
        Guardiola_PositionalSiege_v11:{row:8,variant:null,exact:false,note:'Позиционный дожим против автобуса — ассоциация со строкой 8.'},
        Conte_WideChannels_v11:{row:4,variant:null,exact:false,note:'Широкие каналы — ассоциация со строкой 4; включает оба фланга, ни один вариант не реализован точно.'},
        Klopp_LateGegenpress_v11:{row:12,variant:null,exact:false,note:'Поздний навал — ассоциация со строкой 12; приоритеты и вектор не совпадают.'},
        Simeone_CompactLead_v11:{row:5,variant:null,exact:false,note:'Удержание счёта — ассоциация со строкой 5.'},
        Simeone_EmergencyBlock_v11:{row:5,variant:null,exact:false,note:'Аварийная блокировка — ассоциация со строкой 5.'},
        Allegri_LeadOutlet_v11:{row:5,variant:null,exact:false,note:'Удержание через outlet — ассоциация со строкой 5; outlet не входит в мануальные контроли.'},
        Flick_LeadPressHold_v12:{row:5,variant:null,exact:false,note:'Удержание с прессингом — ассоциация со строкой 5.'}
    };
    const SCHEME_STATES={"midblock_control_4231":"Fixed 4-2-3-1 RW/RM — Unai Emery — Balanced Base","midblock_counter_4411":"Fixed 4-2-3-1 RW/RM — José Mourinho — Clean Counter","box_control":"Fixed 4-2-3-1 RW/RM — Pep Guardiola — Press Escape","arteta_control":"Fixed 4-2-3-1 RW/RM — Mikel Arteta — Safe Possession","press_cooldown":"Fixed 4-2-3-1 RW/RM — Pep Guardiola — Press Cooldown","controlled_push":"Fixed 4-2-3-1 RW/RM — Pep Guardiola — Controlled Push","positional_325":"Fixed 4-2-3-1 RW/RM — Pep Guardiola — Positional Siege","wingback_width":"Fixed 4-2-3-1 RW/RM — Antonio Conte — Wide Channels","gegenpress_424":"Fixed 4-2-3-1 RW/RM — Jürgen Klopp — Late Gegenpress","compact_442":"Fixed 4-2-3-1 RW/RM — Diego Simeone — Compact Lead","low_block_541":"Fixed 4-2-3-1 RW/RM — Diego Simeone — Emergency Block","lead_outlet_4141":"Fixed 4-2-3-1 RW/RM — Massimiliano Allegri — Lead Outlet","lead_press_hold_4231":"Fixed 4-2-3-1 RW/RM — Hansi Flick — Lead Press Hold"};
    const PRESET_SCHEME_STATE={"Emery_BalancedBase_v11":"midblock_control_4231","Mourinho_CleanCounter_v11":"midblock_counter_4411","Guardiola_PressEscape_v11":"box_control","Arteta_SafePossession_v11":"arteta_control","Guardiola_PressCooldown_v11":"press_cooldown","Guardiola_ControlledPush_v11":"controlled_push","Guardiola_PositionalSiege_v11":"positional_325","Conte_WideChannels_v11":"wingback_width","Klopp_LateGegenpress_v11":"gegenpress_424","Simeone_CompactLead_v11":"compact_442","Simeone_EmergencyBlock_v11":"low_block_541","Allegri_LeadOutlet_v11":"lead_outlet_4141","Flick_LeadPressHold_v12":"lead_press_hold_4231"};
    const LADDERS={"defensive":["Emery_BalancedBase_v11","Allegri_LeadOutlet_v11","Flick_LeadPressHold_v12","Simeone_CompactLead_v11","Simeone_EmergencyBlock_v11","Guardiola_PressCooldown_v11"],"balance":["Emery_BalancedBase_v11","Guardiola_PressEscape_v11","Mourinho_CleanCounter_v11","Conte_WideChannels_v11"],"attack":["Guardiola_ControlledPush_v11","Guardiola_PositionalSiege_v11","Klopp_LateGegenpress_v11"]};
    const AUDIT={"primary":["Emery_BalancedBase_v11","Guardiola_PressEscape_v11"],"conditional":["Mourinho_CleanCounter_v11","Conte_WideChannels_v11","Guardiola_ControlledPush_v11","Simeone_CompactLead_v11","Allegri_LeadOutlet_v11","Flick_LeadPressHold_v12"],"restricted":["Guardiola_PositionalSiege_v11","Klopp_LateGegenpress_v11"],"emergency":["Guardiola_PressCooldown_v11","Simeone_EmergencyBlock_v11"],"manualOnly":["Arteta_SafePossession_v11"],"removed":["Bielsa_ChaosPress_att5","Compact_Counter_def3","Emery_BalancedControl4231_neutr","Mourinho_CompactCounter4411_neutr","Pep_BoxControl_bal2","Arteta_Control433_bal3","Pep_PressCooldown_bal2","Pep_ControlledPush_att3","Pep_TwoThreeFive_att3","Conte_WingbackWidth_bal4","Klopp_Gegenpress_att4","Simeone_Compact442_def4","Simeone_LowBlock_def5","Allegri_LeadManagement4141_def1","MidBlock_Control4231_neutr","MidBlock_Counter4411_neutr","Lead_Outlet4141_def1"],"retiredActive":["Compact_Counter_def3","Bielsa_ChaosPress_att5"],"needsMoreData":[],"experimental":["Bielsa_ChaosPress_att5_EXPERIMENT_ONLY"],"blocked":[]};
    const HISTORICAL_COMPACT_COUNTER={
        preset:{def_line:'1',press_line:'1',def_width:'2',press_intense:'2',build_type:'1',build_temp:'3',build_long:'4',build_fast:'4',style:'3',pass_risk:'2',dribble:'3',cross:'2',corner:'1',shot:'3',priority:[]},
        label:'Mourinho Compact Counter 4-4-1-1_neutr',
        formation:['gk','ld','cd1','cd3','rd','lm','dm2','cm2','rm','am2','st2'],
        meta:{group:'defensive',rank:3,role:'counter_outlet',idea:'компактность плюс быстрый подтверждённый выход',use:'только при counterExitAvailable/spaceBehindPress/cleanFirstPass',risk:'без outlet возвращает давление; historical evidence требует осторожности'},
        traits:{attackLanes:['left','right'],build:'direct_counter',tempo:'high',press:'low',risk:'medium',requires:['confirmed_counter_exit'],avoids:['counter_exit_blocked']},
        schemeState:'compact_counter',
        schemeStateLabel:'4-4-1-1 direct counter',
        displayMeta:{trainer:'Mourinho',formation:'4-4-1-1',style:'3',suffix:'_neutr'}
    };

    // Knowledge-pack seed priors (specs/381-tactical-knowledge-pack-hints):
    // the pack supplies LABELED HYPOTHESES, not outcome evidence. A matching
    // seed adds a bounded +3 to the candidate; multiple matches do NOT stack
    // (ruleIds are collected for provenance only); the outcome-evidence delta
    // stays dormant at 0; the total is clamped to ±5. No match is never a veto.
    const KNOWLEDGE_SEED_PRIOR=3;
    const KNOWLEDGE_EVIDENCE_DELTA=0;
    const KNOWLEDGE_DELTA_LIMIT=5;
    const knowledgeAssessmentNone=()=>({delta:0,source:'none',ruleIds:[],n:null,packVersion:null});
    // Approximate mapping of pack conditions onto the runtime context:
    // score_state → exact equality with context.scoreState ('unknown' never
    // matches); minute_min → finite context.minute >= bound; my_bad_min/max →
    // inclusive bounds on context.myBad AND context.myBad > 0 (missing
    // bad-actions normalize to 0 — missing is NOT 0% execution); pressure →
    // context.underPressure === true (approximation of the pack's
    // xG/xT pressure literal).
    const knowledgeRuleMatches=(when,context)=>{
        if(!when||typeof when!=='object')return false;
        if(when.score_state!==undefined){
            if(context.scoreState!==when.score_state||context.scoreState==='unknown')return false;
        }
        if(when.minute_min!==undefined){
            if(typeof context.minute!=='number'||!Number.isFinite(context.minute)||context.minute<when.minute_min)return false;
        }
        if(when.my_bad_min!==undefined||when.my_bad_max!==undefined){
            if(typeof context.myBad!=='number'||!Number.isFinite(context.myBad)||context.myBad<=0)return false;
            if(when.my_bad_min!==undefined&&context.myBad<when.my_bad_min)return false;
            if(when.my_bad_max!==undefined&&context.myBad>when.my_bad_max)return false;
        }
        if(when.pressure!==undefined&&context.underPressure!==true)return false;
        return true;
    };
    const knowledgeAssessment=args=>{
        try{
            const input=args&&typeof args==='object'?args:{};
            const preset=resolvePresetId(input.preset);
            if(typeof preset!=='string'||!preset||!ACTIVE.has(preset))return knowledgeAssessmentNone();
            const pack=(typeof TacticalKnowledgePack!=='undefined'&&TacticalKnowledgePack&&typeof TacticalKnowledgePack.get==='function')?TacticalKnowledgePack.get():null;
            if(!pack||!Array.isArray(pack.rules)||!pack.rules.length)return knowledgeAssessmentNone();
            const context=input.context&&typeof input.context==='object'?input.context:{};
            const packVersion=typeof pack.version==='string'?pack.version:null;
            const matchedIds=[];
            for(const rule of pack.rules){
                const target=resolvePresetId(rule&&rule.recommendation?rule.recommendation.preset:null);
                if(typeof target!=='string'||target!==preset||!ACTIVE.has(target))continue;
                if(!knowledgeRuleMatches(rule.when,context))continue;
                matchedIds.push(String(rule.id));
            }
            if(!matchedIds.length)return{delta:0,source:'none',ruleIds:[],n:null,packVersion};
            matchedIds.sort();
            const total=Math.max(-KNOWLEDGE_DELTA_LIMIT,Math.min(KNOWLEDGE_DELTA_LIMIT,KNOWLEDGE_SEED_PRIOR+KNOWLEDGE_EVIDENCE_DELTA));
            return{delta:total,source:'seed',ruleIds:matchedIds,n:null,packVersion};
        }catch(_){return knowledgeAssessmentNone();}
    };

    const clonePresets=map=>Object.fromEntries(Object.entries(map).map(([name,p])=>[name,Object.assign({},p,{priority:(p.priority||[]).slice()})]));
    const cloneTraits=map=>Object.fromEntries(Object.entries(map).map(([name,t])=>[name,Object.assign({},t,{attackLanes:(t.attackLanes||[]).slice(),requires:(t.requires||[]).slice(),avoids:(t.avoids||[]).slice()})]));
    const removeInactive=map=>{if(!map||typeof map!=='object')return;Object.keys(map).forEach(key=>{if(!ACTIVE.has(key))delete map[key];});};
    removeInactive(typeof BASE_PRESETS!=='undefined'?BASE_PRESETS:null); removeInactive(typeof BASE_LABELS!=='undefined'?BASE_LABELS:null);
    if(typeof BASE_PRESETS!=='undefined')Object.assign(BASE_PRESETS,clonePresets(PRESETS));
    if(typeof BASE_LABELS!=='undefined')Object.assign(BASE_LABELS,LABELS);
    if(typeof TacticPresetLibrary!=='undefined'&&TacticPresetLibrary){TacticPresetLibrary.meta=Object.assign({},META);TacticPresetLibrary.traits=cloneTraits(TRAITS);TacticPresetLibrary.schemeStates=Object.assign({},SCHEME_STATES);TacticPresetLibrary.presetSchemeState=Object.assign({},PRESET_SCHEME_STATE);}
    if(typeof RecommendationEngine!=='undefined'&&RecommendationEngine)RecommendationEngine.getPresetLadder=group=>(LADDERS[group]||[]).slice();
    if(typeof CurrentActionHintEngine!=='undefined'&&CurrentActionHintEngine)CurrentActionHintEngine.PRESET_AUDIT_TIER=Object.fromEntries(Object.entries(AUDIT).map(([k,v])=>[k,Array.isArray(v)?v.slice():v]));

    window.SLFActivePresetRegistry={fixedLineupProfile:JSON.parse(JSON.stringify(FIXED_FORMATION_PROFILE)),defaultPresetId:"Emery_BalancedBase_v11",legacyAliases:Object.assign({},LEGACY_PRESET_ALIASES),resolvePresetId,suiteVersion:SUITE_VERSION,recommendationSchema:RECOMMENDATION_SCHEMA,generatorVersion:'5.61',defaultRiskAppetite:DEFAULT_RISK_APPETITE,active:ACTIVE_PRESET_NAMES.slice(),removed:REMOVED_PRESET_NAMES.slice(),retiredActive:V8_RETIRED_PRESET_NAMES.slice(),presets:clonePresets(PRESETS),labels:Object.assign({},LABELS),meta:Object.assign({},META),useText:useTextFor,isProtectedOwnership,isForeignTarget:snapshot=>!isProtectedOwnership(snapshot),traits:cloneTraits(TRAITS),formations:Object.fromEntries(Object.entries(FORMATIONS).map(([n,p])=>[n,p.slice()])),schemeStates:Object.assign({},SCHEME_STATES),presetSchemeState:Object.assign({},PRESET_SCHEME_STATE),ladders:Object.fromEntries(Object.entries(LADDERS).map(([k,v])=>[k,v.slice()])),displayMeta:Object.assign({},DISPLAY_META),displayOrder:DISPLAY_ORDER.slice(),styleGroups:STYLE_GROUPS.map(x=>Object.assign({},x)),auditTier:AUDIT,fallbackPolicy:'5.61-tactical-suite-v12-hold-current',
        situations:["default_start","pressure_counter","pressure_escape","possession_control","press_cooldown","controlled_chase","positional_siege","width_attack","late_high_pressure","protect_lead","emergency_lock","protect_lead_with_outlet","lead_press_hold"],
        // Canonical control keys live in config.js (TACTIC_CONTROL_KEYS); inline
        // fallback keeps the registry standalone-safe in bare test sandboxes.
        controlFields: typeof TACTIC_CONTROL_KEYS !== 'undefined' ? TACTIC_CONTROL_KEYS.slice() : ['def_line','press_line','def_width','press_intense','build_type','build_temp','build_long','build_fast','style','pass_risk','dribble','cross','corner','shot'],
        inventorySchema:'slf_active_preset_inventory_v3',
        // Bounded evidence adjustment (specs/381): seed priors from the
        // tactical knowledge pack only — labeled hypotheses (+3, non-stacking,
        // clamped ±5), NOT outcome evidence. Cohort/outcome requirements stay
        // reserved for a future evidence contract; no match never vetoes.
        evidenceAdjustment:function(args){
            try{
                const assessment=knowledgeAssessment(args);
                const delta=assessment?Number(assessment.delta):NaN;
                return Number.isFinite(delta)?delta:0;
            }catch(_){return 0;}
        },
        // Pure provenance view over the loaded knowledge pack:
        // {delta, source:'seed'|'none', ruleIds, n, packVersion}. No I/O, no
        // mutation; the pack itself is read synchronously from the loader.
        knowledgeAssessment:function(args){return knowledgeAssessment(args);},
        roleContracts:Object.fromEntries(Object.entries(ROLE_CONTRACTS).map(([id,c])=>[id,Object.assign({},c,{allowedSituations:c.allowedSituations.slice(),entryConditions:c.entryConditions.slice(),exitConditions:c.exitConditions.slice(),hardVetoes:c.hardVetoes.slice(),formation:(FORMATIONS[id]||[]).slice(),controls:Object.assign({},PRESETS[id],{priority:(PRESETS[id]?.priority||[]).slice()}),canon:CANON_MAPPINGS[id]?Object.assign({},CANON_MAPPINGS[id]):null})]))
    };
})();
