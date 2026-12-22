// Door of the photos feature (B171): a picked photo is shrunk, cleaned of metadata and kept on
// the phone, then sent to B170's routes. Never upload a raw photo. The test fake stays inside.
// The camera and photo list are behind the PhotoPicker port (B67).
// Specs: agent-os/specs/2026-12-15-1510-photo-shrink, agent-os/specs/2026-12-21-0230-close-photo
export { photoDeviceFor, photoPickerFor, removeKeptPhotos } from "./device";
export { cleanJpeg } from "./jpeg-clean";
export { isKeptPhotoUri, keptPhotoName, keptPhotoUri, nameFromOldUri } from "./kept-folder";
export type { PhotoDevice, PutAnswer } from "./photo-device";
export type { PhotoPicker, PickAnswer } from "./photo-picker";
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
