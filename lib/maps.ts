// Pautan GOOGLE MAPS (peta, carian dan arah) untuk lokasi Lakoh.
/**
 * Google Maps links for a written address (no API key needed). Used for the
 * facility map on /facilities and the location preview in Office > Facilities.
 * A full address as it appears on Google Maps (with the place name) gives an exact pin.
 */
export const mapEmbedUrl = (address: string, zoom = 16) =>
  `https://maps.google.com/maps?q=${encodeURIComponent(address)}&z=${zoom}&output=embed`;

export const mapSearchUrl = (address: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;

export const directionsUrl = (address: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
