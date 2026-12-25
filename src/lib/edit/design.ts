import type { CompassId } from './compasses'
import type { CrosshairId } from './crosshairs'
import type { HorizonId } from './horizons'
import type { IconPackId } from './icon-packs'
import type { Logo } from './logo'
import type { Effect } from './render'
import type { TextGroup, TextStyle } from './text'
import type { Typeface } from './typefaces'

export interface TextDesign {
  typeface: Typeface
  style: Omit<TextStyle, 'family'>
  groups: TextGroup[]
}

export interface Drawing<Id> {
  id: Id
  color: string
}

export interface GraphicsDesign {
  icons?: Drawing<IconPackId>
  crosshair?: Drawing<CrosshairId>
  horizon?: Drawing<HorizonId>
  compass?: Drawing<CompassId>
  logo?: Logo
  logoColor?: string
  effect: Effect
}

/** The settings a font was last drawn with, so that the dialogs can start from them. */
export interface FontDesign {
  text?: TextDesign
  graphics?: GraphicsDesign
}
