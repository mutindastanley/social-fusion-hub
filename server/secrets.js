const crypto = require('crypto');

const LINK_MS = 24 * 60 * 60 * 1000; // Instagram keeps an unpublished post for up to 24 hours

// Encrypts channel tokens and signs temporary media links. Both keys come from JWT_SECRET,
// so changing it means every business has to connect its channels again.
module.exports = function createSecrets(secret) {
  const deriveKey = (purpose) => Buffer.from(crypto.hkdfSync('sha256', secret, '', purpose, 32));
  const tokenKey = deriveKey('channel tokens');
  const linkKey = deriveKey('media links');

  const encrypt = (value) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', tokenKey, iv);
    const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
  };

  const decrypt = (value) => {
    const raw = Buffer.from(value, 'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', tokenKey, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  };

  const canDecrypt = (value) => {
    try {
      decrypt(value);
      return true;
    } catch (error) {
      return false;
    }
  };

  const sign = (file, expires) => (
    crypto.createHmac('sha256', linkKey).update(`${file}:${expires}`).digest('hex')
  );

  const mediaPath = (post, index) => {
    const expires = Date.now() + LINK_MS;
    return `/api/media/${post._id}/${index}/${expires}/${sign(post.media[index].file, expires)}`;
  };

  const isValidLink = (file, expires, signature) => {
    const expected = Buffer.from(sign(file, expires));
    const given = Buffer.from(String(signature));
    return Number(expires) > Date.now()
      && given.length === expected.length
      && crypto.timingSafeEqual(given, expected);
  };

  return { encrypt, decrypt, canDecrypt, mediaPath, isValidLink };
};
