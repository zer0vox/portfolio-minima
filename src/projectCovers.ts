// Keep the project data usable by the standalone Node CV builder. These
// imports resolve to URLs only. The grid and carousel share each download.
const covers = import.meta.glob<string>("./assets/projects/*.webp", {
  eager: true, import: "default",
});

export function projectCover(path: string) {
  const url = covers["./assets" + path];
  if (!url) throw new Error("Missing project cover " + path);
  return url;
}
