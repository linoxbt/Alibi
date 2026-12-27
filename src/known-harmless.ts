/** Hashes that are harmless by definition. Each needs a reason a reader can check. Keep this list short. */
export const KNOWN_HARMLESS: Record<string, string> = {
  d41d8cd98f00b204e9800998ecf8427e: "MD5 of an empty file: run `printf '' | md5sum`",
  da39a3ee5e6b4b0d3255bfef95601890afd80709: "SHA-1 of an empty file: run `printf '' | sha1sum`",
  e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855: "SHA-256 of an empty file: run `printf '' | sha256sum`",
};
