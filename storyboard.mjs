// Проверка раскадровки и непрерывности персонажей.
export const BACKGROUNDS = ["day", "night", "sunset", "park", "interior", "space", "beach", "school", "street", "apartment", "house", "alley", "basement", "castle", "village", "arena", "locker-room", "stadium", "spaceship", "station", "alien-planet", "forest", "mountain", "cave", "restaurant", "shop", "hospital", "factory", "desert", "snowy-town"];
export const POSES = ["idle", "cheer", "shock", "lift", "point", "flex"];
export const MOODS = ["happy", "joy", "shock", "sad", "angry"];
export const KINDS = ["hero", "person", "car"];
export const ENTERS = ["left", "right", "top"];
export const EFFECTS = ["crowd", "rain", "snow", "fog", "lightning", "spotlight", "dust", "parallax"];
const LOOK_FIELDS = ["color", "pants", "skin", "hair", "cape", "capeColor", "shoesColor", "emblem"];

export function validate(data) {
  const errors = [], warnings = [], tips = [];
  const scenes = (data && data.scenes) || [];
  const characters = (data && data.characters) || [];
  const characterIds = new Set();
  if (scenes.length < 2) errors.push("Нужно минимум 2 сцены: завязка и развязка.");
  if (scenes.length > 8) errors.push("Больше 8 сцен: зритель потеряется. Склей соседние.");
  if (characters.length > 12) errors.push("В characters максимум 12 постоянных персонажей.");
  characters.forEach((ch, i) => {
    if (!ch.id) errors.push(`Персонаж ${i + 1}: нужен уникальный id.`);
    else if (characterIds.has(ch.id)) errors.push(`Повторяется id персонажа «${ch.id}».`);
    else characterIds.add(ch.id);
  });
  const seenLooks = new Map();
  const locationProfiles = new Map();
  let total = 0;
  scenes.forEach((s, i) => {
    const n = `Сцена ${i + 1}`;
    if (s.effects !== undefined && (!Array.isArray(s.effects) || s.effects.some((e) => !EFFECTS.includes(e)))) errors.push(`${n}: effects должны содержать только ${EFFECTS.join(", ")}.`);
    if (Array.isArray(s.effects) && new Set(s.effects).size !== s.effects.length) warnings.push(`${n}: в effects есть повторяющиеся эффекты.`);
    const d = s.duration ?? 4;
    total += d;
    if (d < 2 || d > 8) warnings.push(`${n}: длительность ${d} с. Лучше 3–6 с.`);
    if (!BACKGROUNDS.includes(s.background || "day")) errors.push(`${n}: background должен быть одним из: ${BACKGROUNDS.join("/")}.`);
    if (s.location) {
      if (typeof s.location !== "object" || Array.isArray(s.location)) errors.push(`${n}: location должен быть объектом.`);
      else {
        if (s.location.type && !BACKGROUNDS.includes(s.location.type)) errors.push(`${n}: location.type должен быть одним из: ${BACKGROUNDS.join("/")}.`);
        for (const field of ["name", "description", "lighting", "weather", "continuityId"]) {
          if (s.location[field] !== undefined && typeof s.location[field] !== "string") errors.push(`${n}: location.${field} должен быть строкой.`);
          if (typeof s.location[field] === "string" && s.location[field].length > (field === "description" ? 240 : 80)) warnings.push(`${n}: location.${field} слишком длинное; сократи описание окружения.`);
        }
        if (s.location.props !== undefined && (!Array.isArray(s.location.props) || s.location.props.some((x) => typeof x !== "string" || x.length > 50))) errors.push(`${n}: location.props должен быть массивом коротких строк.`);
        if (Array.isArray(s.location.props) && s.location.props.length > 8) warnings.push(`${n}: location.props — не больше 8 ключевых предметов, иначе кадр перегрузится.`);
      }
    }
    if (s.headline && s.headline.length > 24) warnings.push(`${n}: заголовок «${s.headline}» длиннее 24 знаков, текст сожмётся. Сократи.`);
    if (s.subtitle && s.subtitle.length > 38) warnings.push(`${n}: подзаголовок длиннее 38 знаков.`);
    if (s.caption && s.caption.length > 26) warnings.push(`${n}: реплика длиннее 26 знаков.`);
    if (!s.headline) warnings.push(`${n}: нет headline. Каждая сцена должна называть мысль одной фразой.`);
    if (s.camera?.zoom != null && (s.camera.zoom < 0.8 || s.camera.zoom > 1.6)) errors.push(`${n}: camera.zoom должен быть от 0.8 до 1.6.`);
    if (s.location?.continuityId) {
      const id = s.location.continuityId;
      const profile = JSON.stringify({ type: s.location.type || s.background || "day", name: s.location.name || "", description: s.location.description || "", props: s.location.props || [] });
      const previous = locationProfiles.get(id);
      if (previous && previous !== profile) warnings.push(`${n}: локация «${id}» заметно отличается от предыдущего появления. Сохрани архитектуру и основные предметы, если это то же место.`);
      else if (!previous) locationProfiles.set(id, profile);
    }
    const acts = s.actors || [];
    if (acts.length > 7) warnings.push(`${n}: ${acts.length} персонажей. Больше 7 превращается в кашу.`);
    if (!acts.length) warnings.push(`${n}: пустая сцена, добавь хотя бы одного актёра.`);
    acts.forEach((a, k) => {
      if (!KINDS.includes(a.kind)) errors.push(`${n}, актёр ${k + 1}: kind должен быть ${KINDS.join("/")}.`);
      if (a.pose && !POSES.includes(a.pose)) errors.push(`${n}, актёр ${k + 1}: pose «${a.pose}» неизвестна. Есть: ${POSES.join(", ")}.`);
      if (a.mood && !MOODS.includes(a.mood)) errors.push(`${n}, актёр ${k + 1}: mood «${a.mood}» неизвестно. Есть: ${MOODS.join(", ")}.`);
      if (a.holding === "car" && a.pose !== "lift") warnings.push(`${n}, актёр ${k + 1}: машину держат с pose="lift".`);
      if (a.characterId) {
        if (!characterIds.has(a.characterId)) errors.push(`${n}, актёр ${k + 1}: characterId «${a.characterId}» отсутствует в characters.`);
        const look = Object.fromEntries(LOOK_FIELDS.filter((f) => a[f] !== undefined).map((f) => [f, a[f]]));
        if (Object.keys(look).length) {
          const old = seenLooks.get(a.characterId) || {};
          for (const [field, value] of Object.entries(look)) if (old[field] !== undefined && old[field] !== value)
            warnings.push(`${n}: у персонажа «${a.characterId}» изменилось поле ${field}. Для постоянного образа задай его один раз в characters.`);
          seenLooks.set(a.characterId, { ...old, ...look });
        }
      }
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
    if (scenes.every((s) => (s.location?.type || s.background || "day") === (scenes[0].location?.type || scenes[0].background || "day")) && scenes.length > 3)
      tips.push("Все сцены в одном типе окружения. Если сюжет перемещается, покажи смену места; если нет — добавь движение камеры и новые детали окружения.");
    if (!scenes.some((s) => s.caption)) tips.push("Нет ни одной реплики (caption). Добавь одну на кульминацию.");
    if (!scenes.some((s) => s.camera?.motion || (s.camera?.zoom && s.camera.zoom !== 1))) tips.push("Камера статична. Добавь camera.motion (push-in, pull-out, pan-left, pan-right или shake) в ключевые моменты.");
    const poses = new Set(scenes.flatMap((s) => (s.actors || []).map((a) => a.pose || "idle")));
    if (poses.size < 2) tips.push("Позы одинаковые во всех сценах. Сюжет без смены поз не читается.");
    const last = scenes[scenes.length - 1];
    if (!last.headline || last.headline === scenes[0].headline) tips.push("Финальная сцена должна ломать или поворачивать начало.");
  }
  if (!characters.length) tips.push("Для постоянного внешнего вида между сценами добавь characters и назначай актёрам characterId.");
  if (scenes.some((s) => (s.effects || []).includes("crowd")) && scenes.every((s) => !(s.actors || []).some((a) => a.kind === "person"))) tips.push("Эффект crowd создаёт фоновую массовку; добавь одного-двух person на передний план для взаимодействия.");
  return { ok: errors.length === 0, errors, warnings, tips, total };
}
