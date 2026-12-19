// Door of the photos feature (B171): a picked photo is shrunk, cleaned of metadata and kept on
// the phone, then sent to B170's routes. Never upload a raw photo. The test fake stays inside.
// Spec: agent-os/specs/2026-12-15-1510-photo-shrink
export { photoDeviceFor } from "./device";
export { cleanJpeg } from "./jpeg-clean";
export { isKeptPhotoUri, keptPhotoName, keptPhotoUri, nameFromOldUri } from "./kept-folder";
export type { PhotoDevice, PutAnswer } from "./photo-device";
export { type PhotoErrorCode, type PhotoResult, photoErrorCodes } from "./photo-result";
export {
  fitLongEdge,
  PHOTO_LONG_EDGE,
  PHOTO_QUALITY,
  type PhotoRule,
  photoRuleFor,
  RECEIPT_LONG_EDGE,
  RECEIPT_QUALITY,
} from "./photo-size";
export {
  PHOTO_MIME_TYPE,
  type PhotoInput,
  type PreparedPhoto,
  preparePhoto,
} from "./prepare-photo";
export {
  type PhotoSendAnswer,
  type PhotoSenders,
  type PhotoToSend,
  type StartPhotoBody,
  sendPhoto,
} from "./send-photo";
