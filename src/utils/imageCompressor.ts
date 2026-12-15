/**
 * Compress images before uploading to Firestore to ensure high quality while keeping file size small (~80KB - 200KB).
 * Firestore document limit is 1MB, so this avoids document size errors for camera & gallery photos.
 */
export async function compressImageForChat(
  file: File,
  maxWidth = 1280,
  maxHeight = 1280,
  initialQuality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Calculate aspect-ratio preserved dimensions
        if (width > maxWidth || height > maxHeight) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        // Export as JPEG with compression
        let result = canvas.toDataURL('image/jpeg', initialQuality);

        // If the resulting base64 string is still greater than 600KB, compress further to 0.55
        if (result.length > 600000) {
          result = canvas.toDataURL('image/jpeg', 0.55);
        }

        // If even then greater than 600KB, resize canvas down to 800px
        if (result.length > 600000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.round(width * 0.7);
          smallCanvas.height = Math.round(height * 0.7);
          const smallCtx = smallCanvas.getContext('2d');
          if (smallCtx) {
            smallCtx.fillStyle = '#ffffff';
            smallCtx.fillRect(0, 0, smallCanvas.width, smallCanvas.height);
            smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            result = smallCanvas.toDataURL('image/jpeg', 0.55);
          }
        }

        resolve(result);
      };

      img.onerror = (err) => reject(err);
      img.src = e.target?.result as string;
    };

    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

/**
 * Center-crops and compresses a user gallery photo to a crisp compact square JPEG
 * data URL (<= 20,000 chars) suitable for profile & directory avatar storage.
 */
export async function compressAvatarForProfile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const srcSize = Math.min(img.width, img.height);
        const sx = Math.max(0, Math.floor((img.width - srcSize) / 2));
        const sy = Math.max(0, Math.floor((img.height - srcSize) / 2));

        const trySizes = [192, 160, 128, 96];
        const tryQualities = [0.78, 0.65, 0.52, 0.4];

        for (const targetSize of trySizes) {
          const canvas = document.createElement('canvas');
          canvas.width = targetSize;
          canvas.height = targetSize;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas image processing is unavailable.'));
            return;
          }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, targetSize, targetSize);
          ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, targetSize, targetSize);

          for (const q of tryQualities) {
            const dataUrl = canvas.toDataURL('image/jpeg', q);
            if (dataUrl.length <= 20000) {
              resolve(dataUrl);
              return;
            }
          }
        }

        // Last-resort ultra-compact 80x80 JPEG
        const fallbackCanvas = document.createElement('canvas');
        fallbackCanvas.width = 80;
        fallbackCanvas.height = 80;
        const fCtx = fallbackCanvas.getContext('2d');
        if (!fCtx) {
          reject(new Error('Unable to compress selected image.'));
          return;
        }
        fCtx.fillStyle = '#ffffff';
        fCtx.fillRect(0, 0, 80, 80);
        fCtx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, 80, 80);
        resolve(fallbackCanvas.toDataURL('image/jpeg', 0.45));
      };

      img.onerror = () => reject(new Error('Failed to load the selected image.'));
      img.src = e.target?.result as string;
    };

    reader.onerror = () => reject(new Error('Failed to read the selected image.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Compresses a wallpaper/banner image to <= 220,000 chars so it safely passes
 * Firestore's 250,000 char isSafeMediaUrl limit while staying crisp on chat canvases.
 */
export async function compressWallpaperForTheme(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const attempts = [
          { maxDim: 1280, quality: 0.78 },
          { maxDim: 1080, quality: 0.72 },
          { maxDim: 920, quality: 0.65 },
          { maxDim: 760, quality: 0.58 },
          { maxDim: 640, quality: 0.5 },
        ];

        for (const { maxDim, quality } of attempts) {
          let width = img.width;
          let height = img.height;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas image processing is unavailable.'));
            return;
          }
          ctx.fillStyle = '#0b1120';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          const jpegUrl = canvas.toDataURL('image/jpeg', quality);
          if (jpegUrl.length <= 220000) {
            resolve(jpegUrl);
            return;
          }
        }

        reject(new Error('Image is too large even after compression. Please pick a smaller file.'));
      };

      img.onerror = () => reject(new Error('Failed to load the selected wallpaper image.'));
      img.src = e.target?.result as string;
    };

    reader.onerror = () => reject(new Error('Failed to read the selected wallpaper image.'));
    reader.readAsDataURL(file);
  });
}

