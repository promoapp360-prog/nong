/** Riduce una foto scelta dal telefono/computer (lato lungo massimo 1000 px, JPEG) e la restituisce in base64. */
export async function photoToBase64(file: File, maxSide = 1000): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Scegli un file immagine (JPEG, PNG o WebP).");
  let bmp: ImageBitmap | HTMLImageElement;
  try { bmp = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch {
    bmp = await new Promise<HTMLImageElement>((ok, ko) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Non riesco a leggere questa foto. Prova con un'altra.")); };
      img.src = url;
    });
  }
  const w0 = "naturalWidth" in bmp ? bmp.naturalWidth : bmp.width, h0 = "naturalHeight" in bmp ? bmp.naturalHeight : bmp.height;
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w0 * k)); canvas.height = Math.max(1, Math.round(h0 * k));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height); // niente trasparenze nel JPEG
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(ok => canvas.toBlob(ok, "image/jpeg", 0.82));
  if (!blob) throw new Error("Non riesco a preparare la foto. Prova con un'altra.");
  return await new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => ko(new Error("Lettura della foto non riuscita.")); r.readAsDataURL(blob); });
}
