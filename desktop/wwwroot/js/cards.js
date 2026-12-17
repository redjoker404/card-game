const CARDS = {
  strike: {
    id: "strike",
    name: "出刀",
    type: "本命",
    tip: "伤害 = 蓄力",
    badge: "斩",
    text: "造成等同蓄力的伤害，随后蓄力归 1。常驻手牌，仅此一张。",
    mark: "blade",
  },
  charge: {
    id: "charge",
    name: "蓄力",
    type: "招式",
    tip: "蓄力 +1",
    badge: "蓄",
    text: "出刀蓄力 +1，叠得越高伤害越重。",
    mark: "orb",
  },
  parry: {
    id: "parry",
    name: "振刀",
    type: "招式",
    tip: "反弹 · 本回合",
    badge: "振",
    text: "本回合对手出刀：你不受伤，反弹一半伤害。未出刀则失效。",
    mark: "shield",
  },
  heal: {
    id: "heal",
    name: "回血",
    type: "招式",
    tip: "生命 +2",
    badge: "愈",
    text: "回复 2 点生命，上限 10。",
    mark: "leaf",
  },
  shuffle: {
    id: "shuffle",
    name: "洗牌",
    type: "招式",
    tip: "双方重抽 5",
    badge: "洗",
    text: "双方丢掉除出刀外的手牌，再各拿到 5 张。",
    mark: "spiral",
  },
};

const COLLECTION = ["strike", "charge", "parry", "heal", "shuffle"];
const DRAW_TYPES = ["charge", "parry", "heal", "shuffle"];
const MAX_HP = 10;
const START_HAND = 4;
const SHUFFLE_HAND = 5;
const START_CHARGE = 1;
const HEAL_AMOUNT = 2;
const ROUND_SECONDS = 30;
