const AVATAR_KEY = "ember-profile-v1";

const DEFAULT_AVATARS = [
  {
    id: "ember",
    name: "余烬旅人",
    title: "默认主角",
    src: "avatars/ember.png",
  },
  {
    id: "tide",
    name: "暗潮使徒",
    title: "默认对手",
    src: "avatars/tide.png",
  },
  {
    id: "forge",
    name: "锻心守望",
    title: "铁火气质",
    src: "avatars/forge.png",
  },
  {
    id: "night",
    name: "夜刃行者",
    title: "锋利冷静",
    src: "avatars/night.png",
  },
  {
    id: "verdant",
    name: "青芽医者",
    title: "回春气息",
    src: "avatars/verdant.png",
  },
  {
    id: "void",
    name: "虚空先知",
    title: "神秘威压",
    src: "avatars/void.png",
  },
];

const PROFILE_DEFAULT = {
  playerName: "余烬旅人",
  enemyName: "暗潮使徒",
  playerAvatar: "ember",
  enemyAvatar: "tide",
  customPlayer: null,
  customEnemy: null,
};

function loadProfile() {
  try {
    const raw = localStorage.getItem(AVATAR_KEY);
    if (!raw) return { ...PROFILE_DEFAULT };
    return { ...PROFILE_DEFAULT, ...JSON.parse(raw) };
  } catch {
    return { ...PROFILE_DEFAULT };
  }
}

function saveProfile(profile) {
  localStorage.setItem(AVATAR_KEY, JSON.stringify(profile));
}

function avatarSrc(side, profile) {
  const custom = side === "player" ? profile.customPlayer : profile.customEnemy;
  if (custom) return custom;
  const id = side === "player" ? profile.playerAvatar : profile.enemyAvatar;
  const found = DEFAULT_AVATARS.find((a) => a.id === id);
  return found ? found.src : DEFAULT_AVATARS[0].src;
}

function readImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type.startsWith("image/")) {
      reject(new Error("请选择图片文件（PNG / JPG / WEBP）"));
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      reject(new Error("图片请小于 2.5MB"));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = () => reject(new Error("无法读取该图片"));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("读取失败"));
    reader.readAsDataURL(file);
  });
}
