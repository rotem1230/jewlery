import { TrayPicture } from './TrayPicture'
import dropSheet from '../../../assets/images/studio/drop-clasps.jpg'
import { claspsFor } from '@/src/lib/jewelryCatalog.generated'
import type { ImageSourcePropType } from 'react-native'
import chain_ball from '../../../assets/images/studio/tiles/chain_ball.jpg'
import chain_box from '../../../assets/images/studio/tiles/chain_box.jpg'
import chain_byzantine from '../../../assets/images/studio/tiles/chain_byzantine.jpg'
import chain_cable from '../../../assets/images/studio/tiles/chain_cable.jpg'
import chain_cuban from '../../../assets/images/studio/tiles/chain_cuban.jpg'
import chain_curb from '../../../assets/images/studio/tiles/chain_curb.jpg'
import chain_figaro from '../../../assets/images/studio/tiles/chain_figaro.jpg'
import chain_foxtail from '../../../assets/images/studio/tiles/chain_foxtail.jpg'
import chain_franco from '../../../assets/images/studio/tiles/chain_franco.jpg'
import chain_herringbone from '../../../assets/images/studio/tiles/chain_herringbone.jpg'
import chain_mariner from '../../../assets/images/studio/tiles/chain_mariner.jpg'
import chain_omega from '../../../assets/images/studio/tiles/chain_omega.jpg'
import chain_paperclip from '../../../assets/images/studio/tiles/chain_paperclip.jpg'
import chain_popcorn from '../../../assets/images/studio/tiles/chain_popcorn.jpg'
import chain_rolo from '../../../assets/images/studio/tiles/chain_rolo.jpg'
import chain_rope from '../../../assets/images/studio/tiles/chain_rope.jpg'
import chain_satellite from '../../../assets/images/studio/tiles/chain_satellite.jpg'
import chain_singapore from '../../../assets/images/studio/tiles/chain_singapore.jpg'
import chain_snake from '../../../assets/images/studio/tiles/chain_snake.jpg'
import chain_twisted_curb from '../../../assets/images/studio/tiles/chain_twisted_curb.jpg'
import chain_wheat from '../../../assets/images/studio/tiles/chain_wheat.jpg'
import clasp_box_safety from '../../../assets/images/studio/tiles/clasp_box_safety.jpg'
import clasp_bullet_clutch from '../../../assets/images/studio/tiles/clasp_bullet_clutch.jpg'
import clasp_butterfly from '../../../assets/images/studio/tiles/clasp_butterfly.jpg'
import clasp_comfort_disc from '../../../assets/images/studio/tiles/clasp_comfort_disc.jpg'
import clasp_fishhook from '../../../assets/images/studio/tiles/clasp_fishhook.jpg'
import clasp_flat_back from '../../../assets/images/studio/tiles/clasp_flat_back.jpg'
import clasp_la_pousette from '../../../assets/images/studio/tiles/clasp_la_pousette.jpg'
import clasp_lobster from '../../../assets/images/studio/tiles/clasp_lobster.jpg'
import clasp_omega_back from '../../../assets/images/studio/tiles/clasp_omega_back.jpg'
import clasp_oval_trigger from '../../../assets/images/studio/tiles/clasp_oval_trigger.jpg'
import clasp_screw_back from '../../../assets/images/studio/tiles/clasp_screw_back.jpg'
import clasp_silicone_gold from '../../../assets/images/studio/tiles/clasp_silicone_gold.jpg'
import clasp_spring_ring from '../../../assets/images/studio/tiles/clasp_spring_ring.jpg'
import clasp_toggle from '../../../assets/images/studio/tiles/clasp_toggle.jpg'
import cut_asscher from '../../../assets/images/studio/tiles/cut_asscher.jpg'
import cut_baguette from '../../../assets/images/studio/tiles/cut_baguette.jpg'
import cut_cabochon from '../../../assets/images/studio/tiles/cut_cabochon.jpg'
import cut_cabochon_oval from '../../../assets/images/studio/tiles/cut_cabochon_oval.jpg'
import cut_cushion from '../../../assets/images/studio/tiles/cut_cushion.jpg'
import cut_emerald from '../../../assets/images/studio/tiles/cut_emerald.jpg'
import cut_heart from '../../../assets/images/studio/tiles/cut_heart.jpg'
import cut_marquise from '../../../assets/images/studio/tiles/cut_marquise.jpg'
import cut_oval from '../../../assets/images/studio/tiles/cut_oval.jpg'
import cut_pear from '../../../assets/images/studio/tiles/cut_pear.jpg'
import cut_radiant from '../../../assets/images/studio/tiles/cut_radiant.jpg'
import cut_rose from '../../../assets/images/studio/tiles/cut_rose.jpg'
import cut_round from '../../../assets/images/studio/tiles/cut_round.jpg'
import cut_trillion from '../../../assets/images/studio/tiles/cut_trillion.jpg'
import element_anchor from '../../../assets/images/studio/tiles/element_anchor.jpg'
import element_angel_wings from '../../../assets/images/studio/tiles/element_angel_wings.jpg'
import element_antique_key from '../../../assets/images/studio/tiles/element_antique_key.jpg'
import element_bird from '../../../assets/images/studio/tiles/element_bird.jpg'
import element_butterfly from '../../../assets/images/studio/tiles/element_butterfly.jpg'
import element_clover from '../../../assets/images/studio/tiles/element_clover.jpg'
import element_crescent_moon from '../../../assets/images/studio/tiles/element_crescent_moon.jpg'
import element_cross from '../../../assets/images/studio/tiles/element_cross.jpg'
import element_dolphin from '../../../assets/images/studio/tiles/element_dolphin.jpg'
import element_feather from '../../../assets/images/studio/tiles/element_feather.jpg'
import element_flower from '../../../assets/images/studio/tiles/element_flower.jpg'
import element_hamsa from '../../../assets/images/studio/tiles/element_hamsa.jpg'
import element_heart from '../../../assets/images/studio/tiles/element_heart.jpg'
import element_horseshoe from '../../../assets/images/studio/tiles/element_horseshoe.jpg'
import element_infinity from '../../../assets/images/studio/tiles/element_infinity.jpg'
import element_leaf from '../../../assets/images/studio/tiles/element_leaf.jpg'
import element_letters from '../../../assets/images/studio/tiles/element_letters.jpg'
import element_numbers from '../../../assets/images/studio/tiles/element_numbers.jpg'
import element_paw_print from '../../../assets/images/studio/tiles/element_paw_print.jpg'
import element_seashell from '../../../assets/images/studio/tiles/element_seashell.jpg'
import element_star from '../../../assets/images/studio/tiles/element_star.jpg'
import element_star_of_david from '../../../assets/images/studio/tiles/element_star_of_david.jpg'
import element_tree_of_life from '../../../assets/images/studio/tiles/element_tree_of_life.jpg'
import finish_matte from '../../../assets/images/studio/tiles/finish_matte.jpg'
import finish_polished from '../../../assets/images/studio/tiles/finish_polished.jpg'
import finish_scratched from '../../../assets/images/studio/tiles/finish_scratched.jpg'
import head_bar_channel from '../../../assets/images/studio/tiles/head_bar_channel.jpg'
import head_basket from '../../../assets/images/studio/tiles/head_basket.jpg'
import head_bezel from '../../../assets/images/studio/tiles/head_bezel.jpg'
import head_bridge_accent from '../../../assets/images/studio/tiles/head_bridge_accent.jpg'
import head_bright_cut from '../../../assets/images/studio/tiles/head_bright_cut.jpg'
import head_channel from '../../../assets/images/studio/tiles/head_channel.jpg'
import head_decorative from '../../../assets/images/studio/tiles/head_decorative.jpg'
import head_double_claw_prong from '../../../assets/images/studio/tiles/head_double_claw_prong.jpg'
import head_double_prong from '../../../assets/images/studio/tiles/head_double_prong.jpg'
import head_half_bezel from '../../../assets/images/studio/tiles/head_half_bezel.jpg'
import head_illusion from '../../../assets/images/studio/tiles/head_illusion.jpg'
import head_peg_head from '../../../assets/images/studio/tiles/head_peg_head.jpg'
import head_trellis from '../../../assets/images/studio/tiles/head_trellis.jpg'
import head_v_prong from '../../../assets/images/studio/tiles/head_v_prong.jpg'
import profile_flat from '../../../assets/images/studio/tiles/profile_flat.jpg'
import profile_half_round from '../../../assets/images/studio/tiles/profile_half_round.jpg'
import row_band_bar from '../../../assets/images/studio/tiles/row_band_bar.jpg'
import row_band_bead_bright_cut from '../../../assets/images/studio/tiles/row_band_bead_bright_cut.jpg'
import row_band_bezel from '../../../assets/images/studio/tiles/row_band_bezel.jpg'
import row_band_channel from '../../../assets/images/studio/tiles/row_band_channel.jpg'
import row_band_fishtail from '../../../assets/images/studio/tiles/row_band_fishtail.jpg'
import row_band_french_v_split from '../../../assets/images/studio/tiles/row_band_french_v_split.jpg'
import row_band_gypsy_flush from '../../../assets/images/studio/tiles/row_band_gypsy_flush.jpg'
import row_band_scallop from '../../../assets/images/studio/tiles/row_band_scallop.jpg'
import row_band_shared_prong from '../../../assets/images/studio/tiles/row_band_shared_prong.jpg'
import row_band_surface_prong from '../../../assets/images/studio/tiles/row_band_surface_prong.jpg'
import row_pave from '../../../assets/images/studio/tiles/row_pave.jpg'
import shank_double from '../../../assets/images/studio/tiles/shank_double.jpg'
import shank_single from '../../../assets/images/studio/tiles/shank_single.jpg'
import shank_split from '../../../assets/images/studio/tiles/shank_split.jpg'
import shank_triple from '../../../assets/images/studio/tiles/shank_triple.jpg'
import stone_chalcedony from '../../../assets/images/studio/tiles/stone_chalcedony.jpg'
import stone_clear_quartz from '../../../assets/images/studio/tiles/stone_clear_quartz.jpg'
import stone_garnet from '../../../assets/images/studio/tiles/stone_garnet.jpg'
import stone_lapis_lazuli from '../../../assets/images/studio/tiles/stone_lapis_lazuli.jpg'
import stone_moissanite from '../../../assets/images/studio/tiles/stone_moissanite.jpg'
import stone_prasiolite from '../../../assets/images/studio/tiles/stone_prasiolite.jpg'
import stone_tsavorite from '../../../assets/images/studio/tiles/stone_tsavorite.jpg'

/**
 * The pictures on the studio's buttons (the client's notes of 17.12): settings, chains and clasps
 * are the client's own pictures; the rest are drawn by the design engine
 * (backend/scripts/studio-tiles.ts).
 */
const TILES: Readonly<Record<string, ImageSourcePropType>> = {
  chain_ball,
  chain_box,
  chain_byzantine,
  chain_cable,
  chain_cuban,
  chain_curb,
  chain_figaro,
  chain_foxtail,
  chain_franco,
  chain_herringbone,
  chain_mariner,
  chain_omega,
  chain_paperclip,
  chain_popcorn,
  chain_rolo,
  chain_rope,
  chain_satellite,
  chain_singapore,
  chain_snake,
  chain_twisted_curb,
  chain_wheat,
  clasp_box_safety,
  clasp_bullet_clutch,
  clasp_butterfly,
  clasp_comfort_disc,
  clasp_fishhook,
  clasp_flat_back,
  clasp_la_pousette,
  clasp_lobster,
  clasp_omega_back,
  clasp_oval_trigger,
  clasp_screw_back,
  clasp_silicone_gold,
  clasp_spring_ring,
  clasp_toggle,
  cut_asscher,
  cut_baguette,
  cut_cabochon,
  cut_cabochon_oval,
  cut_cushion,
  cut_emerald,
  cut_heart,
  cut_marquise,
  cut_oval,
  cut_pear,
  cut_radiant,
  cut_rose,
  cut_round,
  cut_trillion,
  element_anchor,
  element_angel_wings,
  element_antique_key,
  element_bird,
  element_butterfly,
  element_clover,
  element_crescent_moon,
  element_cross,
  element_dolphin,
  element_feather,
  element_flower,
  element_hamsa,
  element_heart,
  element_horseshoe,
  element_infinity,
  element_leaf,
  element_letters,
  element_numbers,
  element_paw_print,
  element_seashell,
  element_star,
  element_star_of_david,
  element_tree_of_life,
  finish_matte,
  finish_polished,
  finish_scratched,
  head_bar_channel,
  head_basket,
  head_bezel,
  head_bridge_accent,
  head_bright_cut,
  head_channel,
  head_decorative,
  head_double_claw_prong,
  head_double_prong,
  head_half_bezel,
  head_illusion,
  head_peg_head,
  head_trellis,
  head_v_prong,
  profile_flat,
  profile_half_round,
  row_band_bar,
  row_band_bead_bright_cut,
  row_band_bezel,
  row_band_channel,
  row_band_fishtail,
  row_band_french_v_split,
  row_band_gypsy_flush,
  row_band_scallop,
  row_band_shared_prong,
  row_band_surface_prong,
  row_pave,
  shank_double,
  shank_single,
  shank_split,
  shank_triple,
  stone_chalcedony,
  stone_clear_quartz,
  stone_garnet,
  stone_lapis_lazuli,
  stone_moissanite,
  stone_prasiolite,
  stone_tsavorite,
}

const dropCodes = new Set(claspsFor('EARRINGS', 'drop'))
const isDropClasp = (code: string) => dropCodes.has(code)

export function tileSource(name: string): ImageSourcePropType | null {
  return TILES[name] ?? (name.startsWith('clasp_') && isDropClasp(name.slice(6).toUpperCase()) ? dropSheet : null)
}

/** One of the studio's pictures by its name (`head_basket`, `chain_rope`…); nothing when there is none. */
export function StudioTile({ name, size }: { name: string; size: number }) {
  const source = tileSource(name)
  const code = name.startsWith('clasp_') ? name.slice(6).toUpperCase() : undefined
  return source ? <TrayPicture source={source} settingCode={code} size={size} /> : null
}
