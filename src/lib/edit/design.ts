import type { CompassStyle } from './compasses'
import type { CrosshairStyle } from './crosshairs'
import type { HorizonStyle } from './horizons'
import type { IconStyle } from './icon-packs'
import type { Logo } from './logo'
import type { Effect } from './render'
import type { TextGroup, TextStyle } from './text'
import type { Typeface } from './typefaces'

export interface TextDesign {
  typeface: Typeface
  style: Omit<TextStyle, 'family'>
  groups: TextGroup[]
}

export interface Drawing<Style> {
  id: Style
  color: string
}

export interface GraphicsDesign {
  icons?: Drawing<IconStyle>
  crosshair?: Drawing<CrosshairStyle>
  horizon?: Drawing<HorizonStyle>
  compass?: Drawing<CompassStyle>
  logo?: Logo
  logoColor?: string
  effect: Effect
}

/** The settings a font was last drawn with, so that the dialogs can start from them. */
export interface FontDesign {
  text?: TextDesign
  graphics?: GraphicsDesign
}
