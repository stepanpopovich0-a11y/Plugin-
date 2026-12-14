// Проверка раскадровки: плагин «думает» за модель — ищет типичные ошибки до рендера.
export const BACKGROUNDS = ["day", "night", "sunset"];
export const POSES = ["idle", "cheer", "shock", "lift", "point", "flex"];
export const MOODS = ["happy", "joy", "shock", "sad", "angry"];
export const KINDS = ["hero", "person", "car"];
export const ENTERS = ["left", "right", "top"];

export function validate(data) {
  const errors = [], warnings = [], tips = [];
  const scenes = (data && data.scenes) || [];
  if (scenes.length < 2) errors.push("Нужно минимум 2 сцены: завязка и развязка.");
  if (scenes.length > 8) errors.push("Больше 8 сцен: зритель потеряется. Склей соседние.");
  let total = 0;
  scenes.forEach((s, i) => {
    const n = `Сцена ${i + 1}`;
    const d = s.duration ?? 4;
    total += d;
    if (d < 2 || d > 8) warnings.push(`${n}: длительность ${d} с. Лучше 3–6 с.`);
    if (!BACKGROUNDS.includes(s.background || "day")) errors.push(`${n}: background должен быть ${BACKGROUNDS.join("/")}.`);
    if (s.headline && s.headline.length > 24) warnings.push(`${n}: заголовок «${s.headline}» длиннее 24 знаков, текст сожмётся. Сократи.`);
    if (s.subtitle && s.subtitle.length > 38) warnings.push(`${n}: подзаголовок длиннее 38 знаков.`);
    if (s.caption && s.caption.length > 26) warnings.push(`${n}: реплика длиннее 26 знаков.`);
    if (!s.headline) warnings.push(`${n}: нет headline. Каждая сцена должна называть мысль одной фразой.`);
    const acts = s.actors || [];
    if (acts.length > 7) warnings.push(`${n}: ${acts.length} персонажей. Больше 7 превращается в кашу.`);
    if (!acts.length) warnings.push(`${n}: пустая сцена, добавь хотя бы одного актёра.`);
    acts.forEach((a, k) => {
      if (!KINDS.includes(a.kind)) errors.push(`${n}, актёр ${k + 1}: kind должен быть ${KINDS.join("/")}.`);
      if (a.pose && !POSES.includes(a.pose)) errors.push(`${n}, актёр ${k + 1}: pose «${a.pose}» неизвестна. Есть: ${POSES.join(", ")}.`);
      if (a.mood && !MOODS.includes(a.mood)) errors.push(`${n}, актёр ${k + 1}: mood «${a.mood}» неизвестно. Есть: ${MOODS.join(", ")}.`);
      if (a.holding === "car" && a.pose !== "lift") warnings.push(`${n}, актёр ${k + 1}: машину держат с pose="lift".`);
    });
    const heroes = acts.filter((a) => a.kind === "hero");
    if (heroes.length > 1) warnings.push(`${n}: несколько героев. Главный должен быть один.`);
    heroes.forEach((h) => acts.forEach((p) => {
      if (p.kind === "person" && Math.abs((p.x ?? 50) - (h.x ?? 50)) < 10) warnings.push(`${n}: человек стоит вплотную к герою (x=${p.x}). Отодвинь на 15+.`);
    }));
    if (s.meter) {
      const { from = 100, to = from } = s.meter;
      if (from < 0 || from > 100 || to < 0 || to > 100) errors.push(`${n}: meter.from/to в пределах 0–100.`);
    }
  });
  if (total > 60) errors.push(`Общая длина ${total} с. Максимум 60 с.`);
  if (total > 40) warnings.push(`Общая длина ${total} с. Для короткого видео лучше 15–30 с.`);
  if (scenes.length >= 2) {
    if (scenes.every((s) => (s.background || "day") === (scenes[0].background || "day")) && scenes.length > 3)
      tips.push("Все сцены на одном фоне. Смени фон (day → night) на повороте сюжета.");
    if (!scenes.some((s) => s.caption)) tips.push("Нет ни одной реплики (caption). Добавь одну на кульминацию.");
    if (!scenes.some((s) => s.meter)) tips.push("Нет полоски meter. Она хорошо показывает изменение: поставь на 100% и опусти в финале.");
    const poses = new Set(scenes.flatMap((s) => (s.actors || []).map((a) => a.pose || "idle")));
    if (poses.size < 2) tips.push("Позы одинаковые во всех сценах. Сюжет без смены поз не читается.");
    const last = scenes[scenes.length - 1];
    if (!last.headline || last.headline === scenes[0].headline) tips.push("Финальная сцена должна ломать или поворачивать начало.");
  }
  return { ok: errors.length === 0, errors, warnings, tips, total };
}
