// What the game itself reports to a screen while nothing special is going on: survival mode, mouse and keyboard, no dialog,
// nothing loading. Used only where neither the pack nor the simulation gives a value, so the branches of a screen that
// exclude each other do not end up on top of each other.
const off=`
 #tts_enabled #is_using_gamepad #using_gamepad #is_using_gamepad_override #gamepad_being_used #gamepad_and_mouse_being_used
 #gamepad_cursor_visible #gamepad_helper_visible #gamepad_helper_a_visible #gamepad_helper_x_visible #gamepad_helper_y_visible
 #gamepad_helper_ls_visible #gamepad_helper_rs_visible #gamepad_helper_trigger_visible #bumper_tooltips_visible #x_helper_visible
 #are_gamepad_quick_select_helpers_visible #is_emote_gamepad_helper_visible #is_gamepad_tip #keyboard_helper_visible
 #safezone_outer_left #safezone_inner_left #safezone_outer_right #safezone_inner_right
 #safezone_outer_top #safezone_inner_top #safezone_outer_bottom #safezone_inner_bottom

 #item_lock_in_inventory #item_lock_in_slot #item_lock #inventory_selected_item_lock_in_inventory #inventory_selected_item_lock_in_slot
 #is_selected_slot #item_durability_visible #selected_item_durability_visible #item_storage_visible #selected_item_storage_visible
 #stack_splitting_bar_visible #classic_stack_splitting_overlay_visible #pocket_stack_splitting_overlay_visible
 #progressive_select_down_visible #progressive_select_up_visible #progressive_select_left_side_visible #progressive_select_right_side_visible
 #progress_bar_visible #touch_progress_bar_visible #show_hovered_selected_inventory_slot
 #is_container_screen #is_selected_bundle_empty #is_selected_bundle_full #bundle_has_selected_item #bundle_selected_item_visible
 #show_bundle_tooltip_hover #show_bundle_tooltip_pocket #show_bundle_item_slot #show_persistent_bundle_hover_text

 #is_creative_mode #is_creative_layout #is_creative_layout_button_visible #is_creative_and_creative_layout #is_creative_and_recipe_book_layout
 #is_survival_layout #show_clear_text_button #needs_crafting_table #scroll_bar_visible
 #items_tab_visible_not_leftmost #blocks_tab_is_leftmost #cross_out_icon #trade_cross_out_visible #cost_text_red
 #has_only_horse_armor_slot #has_only_carpet_slot #has_only_nautilus_armor_slot #has_carpet_and_saddle_slot #has_nautilus_armor_and_saddle_slot
 #is_clone_mode #is_rename_mode #is_locator_map_mode #is_extend_mode #is_locked_mode #is_basic_map_mode
 #unselectable_dust_is_visible #unselectable_button_visibility #inactive_enchant
 #single_slash_visible #double_slash_visible #trade_price_different
 #show_input_overlay_armors_and_tools #show_material_overlay_ingot
 ${[0,1,2,3,4,5,6,7,8].map(slot=>'#button_visible'+slot).join(' ')}

 #hud_visible_not_centered #hud_visible_centered_touch #hotbar_visible_not_centered #hotbar_visible_not_centered_resizable
 #hotbar_with_locator_bar #hotbar_no_xp_bar #hotbar_elipses_left_visible #hotbar_elipses_right_visible #inventory_touch_button
 #is_spectator_mode #is_riding_bubbles #creative_horse_hearts #survival_horse_hearts #horse_hearts_touch
 #reset_modal_visible #close_without_saving_modal_visible #layout_customization_main_panel_visible #layout_customization_sub_panel_visible
 #hint_drag_visible #hint_deselect_visible #hint_saved_visible #wysiwyg_control_selected #wysiwyg_no_control_selected
 #boss_hud_padding #boss_hud_touch_padding #on_new_death_screen #editor_chat_visible #editor_chat_layout_active #emote_tips_visible
 #left_tips_visible #auto_save_animation_visible

 #picking #signing #exporting #edit_controls_active #is_photo_page
 #cancel_visible #retry_and_abort_visible #server_transfer_body_visible #edu_cloud_download_error #edu_cloud_upload_error
 #page_loading_visible #store_error_visible #coin_purchase_in_progress #loading_patch_notes #is_loading #loading_friends
 #loading_legacy_worlds_grid_visible #loading_personal_realms_grid_visible #loading_friends_realms_grid_visible #loading_servers_progress_visible
 #loading_message_visible #progress_loading_visible #immersive_reader_loading #immersive_reader_error #warning_content_visible #dual_label_visible
 #no_local_worlds #no_local_worlds_switch_setting_visible #device_sunsetting #multiplayer_blocked_panel_visible #feature_server_message_visible
 #is_trial_version #disabled_play_button_visible #is_realm_expired #store_button_secondary_disabled
 #play_button_disabled #save_button_disabled #maximized_edit_visible #maximized_input_visible #char_limit_warning_visible
 #student_view_visible #advanced_visible #friends_tab_show_bouncing #showing_new_player_flow_buttons #screen_needs_rebuild #marketplace_disabled
 #has_new_messages #host_main_visible #host_teleport_main_visible #host_teleport_players_visible #host_time_visible #host_weather_visible
 #chat_coordinate_dropdown_visible #realms_invite_links_loading_message_visible #realms_invite_links_loading_failed_message_visible
 #realms_subscription_loading_message_visible #realms_subscription_loading_failed_message_visible
 #realms_advanced_loading_message_visible #realms_advanced_loading_failed_message_visible #touch_being_used #is_touch_mode`;
const on=`
 #not_data_bound #slider_enabled #text_box_enabled #text_edit_box_visible #close_button_visible #is_using_mouse #keyboard_being_used
 #is_recipe_book_layout #is_left_tab_search #items_tab_visible #items_tab_is_leftmost #blocks_tab_visible_not_leftmost #food_tab_visible
 #construction_tab_visible #equipment_tab_visible #nature_tab_visible #cost_text_green
 #is_chested #has_saddle_slot #has_horse_armor_and_saddle_slot #is_none_mode #selectable_dust_is_visible #selectable_button_visibility #active_enchant
 #item_valid #trade_possible #trade_toggle_enabled #is_tier_unlocked #show_input_overlay_armors #show_material_overlay_all #show_input_overlay_templates
 #hud_visible #hud_visible_centered #hud_visible_centered_gui_elements #hotbar_visible #hotbar_with_xp_bar #show_survival_ui #is_armor_visible
 #is_not_riding_bubbles #viewing #editable #is_text_page #page_visible #loading_bar_visible #teacher_view_visible #basic_visible #single_label_visible
 #upload_content_visible #store_button_secondary_enabled #is_network_available #cross_platform_enabled #service_image_repo_ready
 #save_button_enabled #submit_button_visible #respawn_visible #quit_visible #buttons_and_deathmessage_visible`;
// Holding a touch device changes these.
const touch={
 '#touch_being_used':true,'#is_touch_mode':true,'#is_using_mouse':false,'#keyboard_being_used':false,
 '#is_left_tab_inventory':true,'#is_left_tab_search':false,'#hud_visible_centered':false,'#hud_visible_centered_touch':true,'#inventory_touch_button':true
};
const names=list=>list.trim().split(/\s+/);
const desktopState={...Object.fromEntries(names(off).map(name=>[name,false])),...Object.fromEntries(names(on).map(name=>[name,true])),
 '#is_left_tab_inventory':false,'#container_item_background':0,'#container_item_modifier':0,'#inbox_icon_state':1};
const touchState={...desktopState,...touch};
export const engineState=(simulation={})=>(simulation.pocketScreen??simulation.touch)?touchState:desktopState;

const NAME='(#\\w+)',EITHER=new RegExp(`^\\(\\s*not\\s+\\(?\\s*${NAME}\\s*\\)?\\s*\\)$`),CHOICE=new RegExp(`^\\(\\s*${NAME}\\s*=\\s*(?:'([^']*)'|(-?\\d+(?:\\.\\d+)?))\\s*\\)$`),PLAIN=/^\(?\s*(#\w+)\s*\)?$/;
const targetOf=binding=>binding.binding_type==='view'?binding.target_property_name:binding.binding_name_override??binding.binding_name;

/**
 * Names no table knows, for example from newer game versions or other packs' scripts. Where one control waits for "#x" and
 * another for "(not #x)", only one of them can be on screen, so "#x" counts as off. Of several "(#x = 1)", "(#x = 2)" the
 * first one counts. Anything else stays unknown.
 */
export function exclusiveDefaults(ns){
 const plain=new Set(),negated=new Set(),choices=new Map(),result={};
 for(const n of ns)for(const binding of Array.isArray(n.obj?.bindings)?n.obj.bindings:[]){
  if(!binding||targetOf(binding)!=='#visible')continue;
  const source=binding.binding_type==='view'?binding.source_property_name:binding.binding_name;if(typeof source!=='string')continue;
  let match=PLAIN.exec(source);if(match){plain.add(match[1]);continue;}
  match=EITHER.exec(source);if(match){negated.add(match[1]);continue;}
  match=CHOICE.exec(source);if(!match)continue;
  if(!choices.has(match[1]))choices.set(match[1],new Set());choices.get(match[1]).add(match[2]??Number(match[3]));
 }
 for(const [name,values]of choices)if(values.size>1)result[name]=[...values][0];
 for(const name of negated)if(plain.has(name))result[name]=false;
 return result;
}
