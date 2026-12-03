import { getBearerToken, validateJWT } from "../auth";
import { respondWithJSON } from "./json";
import { getVideo, updateVideo } from "../db/videos";
import type { ApiConfig } from "../config";
import type { BunRequest } from "bun";
import { BadRequestError, NotFoundError, UserForbiddenError } from "./errors";
import path from "path";
import { mediaTypeToExt } from "./assets";
import { randomBytes } from "crypto";

const MAX_UPLOAD_SIZE = 10 << 20;

export async function handlerUploadThumbnail(cfg: ApiConfig, req: BunRequest) {
  const { videoId } = req.params as { videoId?: string };
  if (!videoId) {
    throw new BadRequestError("Invalid video ID");
  }

  const token = getBearerToken(req.headers);
  const userID = validateJWT(token, cfg.jwtSecret);

  console.log("uploading thumbnail for video", videoId, "by user", userID);

  const formData = await req.formData();
  const thumbnail = formData.get("thumbnail");

  if (!(thumbnail instanceof File)) {
    throw new BadRequestError("Thumbnail file missing");
  }

  if (thumbnail.size > MAX_UPLOAD_SIZE) {
    throw new BadRequestError("Thumbnail size too large");
  }

  const video = getVideo(cfg.db, videoId);

  if (!video) {
    throw new NotFoundError("Video not found");
  }

  if (video.userID !== userID) {
    throw new UserForbiddenError("Forbidden action");
  }

  if (!["image/png", "image/jpeg"].includes(thumbnail.type)) {
    throw new BadRequestError("Unsupported image type");
  }

  const fileName = `${randomBytes(32).toString("base64url")}${mediaTypeToExt(thumbnail.type)}`;
  const dataUrl = path.join(cfg.assetsRoot, fileName);
  await Bun.write(dataUrl, thumbnail);

  video.thumbnailURL = `http://localhost:${cfg.port}/assets/${fileName}`;

  updateVideo(cfg.db, video);

  return respondWithJSON(200, video);
}
