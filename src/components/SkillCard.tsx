import { CARDS, cardText } from "@/lib/mage";

/** Emblem file for a card: nth card of its element picks <element>_0n.svg (neutral cards borrow the demon set). */
function artOf(id: string) {
  const el = CARDS[id].el;
  const same = Object.keys(CARDS).filter((k) => CARDS[k].el === el);
  return `/kippy/game/cards/${el ?? "demon"}_0${(same.indexOf(id) % 5) + 1}.svg`;
}

type Props = {
  id: string;
  level?: number;
  size?: "hand" | "lg" | "sm";
  disabled?: boolean;
  onClick?: () => void;
};

/** A skill card. With onClick it is a button (hand, reward pick); without, a plain card (workshop, previews). */
export default function SkillCard({ id, level = 1, size = "hand", disabled, onClick }: Props) {
  const def = CARDS[id];
  const text = cardText(id, level);
  const body = (
    <>
      <span className="sk-cost" aria-hidden>{def.cost}</span>
      <span className="sk-art" aria-hidden><img src={artOf(id)} alt="" draggable={false} /></span>
      <span className="sk-name">{def.name}</span>
      <span className="sk-text">{text}</span>
      <span className="sk-lv" aria-hidden>{[1, 2, 3].map((k) => <i key={k} data-on={level >= k} />)}</span>
    </>
  );
  const common = { className: "skill", "data-el": def.el ?? "none", "data-size": size } as const;
  const label = `${def.name} ค่ามานา ${def.cost} เลเวล ${level} ${text}`;
  return onClick
    ? <button type="button" {...common} disabled={disabled} aria-label={label} onClick={onClick}>{body}</button>
    : <div {...common} role="group" aria-label={label}>{body}</div>;
}
