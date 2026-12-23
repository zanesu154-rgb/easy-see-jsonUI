// Flags the game sets itself and no UI file defines. The preview stands for an ordinary
// client: no education or console edition, no editor, no trial. Packs and simulation data override these.
const OFF=['education_edition','is_ps4','is_ps5','nx_os','is_ios','is_android','apple_os','google_os','microsoft_os','ms_platform','osx_edition','win10_edition','xbox_one',
 'console_edition','is_console','thirdpartyconsole','is_holographic','is_big_screen','is_low_memory_device','is_pregame','is_publish','pre_release','beta_build','creator_build','is_preview_app',
 'trial','is_new_trial_mode_enabled','is_editor_mode_enabled','is_editor_playtest_roundtrip','is_worldbuilder','is_on_3p_server','is_secondary_client','is_mp_client','is_multiplayer_client',
 'is_inviting_to_realm','is_realms_enabled','is_xboxlive_enabled','is_mashup','store_disabled','debug_settings','show_debug_panel','test_infrastructure_disabled','use_animation','can_splitscreen',
 'showing_new_player_flow_buttons','edu_save_to_cloud_on','settings_spatial_pattern_fix_enabled','ignore_3rd_party_servers','ignore_add_servers'];
export const platformVariables=Object.freeze(Object.fromEntries(OFF.map(name=>['$'+name,false])));
