/** Where the pictures of a map come from. They need no key. */
export interface MapStyle {
  label: string
  urlOf: (zoom: number, column: number, row: number) => string
  /** Larger pictures have no more details. */
  maxZoom: number
  isDark?: boolean
}

/** © OpenStreetMap contributors, https://www.openstreetmap.org/copyright */
const OPEN_STREET_MAP: MapStyle = {
  label: 'Map',
  urlOf: (zoom, column, row) => `https://tile.openstreetmap.org/${zoom}/${column}/${row}.png`,
  maxZoom: 19,
}

/** Map data: © OpenStreetMap contributors, SRTM. Map style: © OpenTopoMap (CC-BY-SA) */
const OPEN_TOPO_MAP: MapStyle = {
  label: 'Terrain',
  urlOf: (zoom, column, row) => `https://a.tile.opentopomap.org/${zoom}/${column}/${row}.png`,
  maxZoom: 17,
}

/** © Esri, Vantor, Earthstar Geographics, and the GIS User Community */
const WORLD_IMAGERY: MapStyle = {
  label: 'Satellite',
  urlOf: (zoom, column, row) =>
    `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${row}/${column}?blankTile=false`,
  // Closer pictures are only of cities and some countries.
  maxZoom: 17,
}

export const MAP_STYLES: MapStyle[] = [
  OPEN_STREET_MAP,
  { ...OPEN_STREET_MAP, label: 'Dark map', isDark: true },
  OPEN_TOPO_MAP,
  WORLD_IMAGERY,
]
