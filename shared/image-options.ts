import type { ImageModelOption, ImageSize, PublicImageModel, Quality, TaskMode } from './types.js';

export const imageSizeLabels: Record<ImageSize, string> = {
  '1024x1024': '1:1 方形 · 1024×1024',
  '1254x1254': '1:1 方形 · 1254×1254',
  '1536x1024': '3:2 横向 · 1536×1024',
  '1024x1536': '2:3 竖向 · 1024×1536',
  '2048x2048': '1:1 方形 · 2048×2048（2K）',
  '2880x2880': '1:1 方形 · 2880×2880',
  '4096x4096': '1:1 方形 · 4096×4096（4K）',
};

export function modelOptions(model: PublicImageModel): ImageModelOption[] {
  if (model.options) return model.options;
  return model.modes.flatMap(mode => model.sizes.flatMap(size => model.qualities.map(quality => ({
    mode, size, quality, maxImages: model.maxImages, unitPrice: model.prices[mode][quality],
  }))));
}

export function selectModelOption(model: PublicImageModel, mode: TaskMode, size: ImageSize, quality: Quality) {
  const options = modelOptions(model).filter(option => option.mode === mode);
  return options.find(option => option.size === size && option.quality === quality)
    ?? options.find(option => option.size === size)
    ?? options.find(option => option.quality === quality)
    ?? options[0];
}
