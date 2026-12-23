// Identifies a file from its first bytes, because the type a browser sends can be faked
module.exports = (head) => {
  const ascii = (start, end) => head.toString('latin1', start, end);
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return 'image/jpeg';
  if (ascii(0, 8) === '\x89PNG\r\n\x1a\n') return 'image/png';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'qt  ') return 'video/quicktime';
    // Photos such as HEIC use the same container, so accept only known video brands
    if (/^(iso[m2-9]|mp4[12]|avc1|M4V |MSNV|mmp4|dash|3g[p2])/.test(brand)) return 'video/mp4';
  }
  return null;
};
