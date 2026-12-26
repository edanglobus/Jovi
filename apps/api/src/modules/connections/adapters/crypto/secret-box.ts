// AES-256-GCM for vendor secrets: "v1.<key id>.<base64url(iv | ciphertext | tag)>". The owner is the
// additional data, so a value moved to another row does not open. platform/sealed-token.ts is for
// links in emails: short, one key, no owner.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import type { SecretBox } from "../../application/ports";
import type { SecretOwner } from "../../domain/secret";

const IV_BYTES = 12;
const TAG_BYTES = 16;

const secretSchema = z.object({
  access: z.string(),
  renewal: z.string().optional(),
  user: z.string().optional(),
});

/** An array, not an object: its order never changes. */
const boundTo = (owner: SecretOwner) =>
  Buffer.from(
    JSON.stringify([owner.businessId, owner.userId, owner.provider, owner.vendorAccountId]),
  );

/** `keys` is CONNECTIONS_KEY, "id:secret" with commas between. The first seals; the others only open,
 * so a new key can come in before the old one goes. */
export function createSecretBox(keys: string): SecretBox {
  const ring = keys.split(",").map((entry) => {
    const at = entry.indexOf(":");
    const key = createHash("sha256")
      .update(`connections:${entry.slice(at + 1)}`)
      .digest();
    return { id: entry.slice(0, at), key };
  });
  const [current] = ring;
  if (!current) throw new Error("CONNECTIONS_KEY has no key");

  return {
    seal: (owner, secret) => {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv("aes-256-gcm", current.key, iv);
      cipher.setAAD(boundTo(owner));
      const text = Buffer.concat([cipher.update(JSON.stringify(secret), "utf8"), cipher.final()]);
      const bytes = Buffer.concat([iv, text, cipher.getAuthTag()]);
      return `v1.${current.id}.${bytes.toString("base64url")}`;
    },
    open: (owner, sealed) => {
      const [version, id, body] = sealed.split(".");
      const known = ring.find((entry) => entry.id === id);
      if (version !== "v1" || !known || !body) return null;
      const bytes = Buffer.from(body, "base64url");
      if (bytes.length <= IV_BYTES + TAG_BYTES) return null;
      try {
        const decipher = createDecipheriv("aes-256-gcm", known.key, bytes.subarray(0, IV_BYTES), {
          authTagLength: TAG_BYTES,
        });
        decipher.setAAD(boundTo(owner));
        decipher.setAuthTag(bytes.subarray(-TAG_BYTES));
        const text = Buffer.concat([
          decipher.update(bytes.subarray(IV_BYTES, -TAG_BYTES)),
          decipher.final(),
        ]).toString("utf8");
        return { secret: secretSchema.parse(JSON.parse(text)), oldKey: known !== current };
      } catch {
        return null;
      }
    },
  };
}
