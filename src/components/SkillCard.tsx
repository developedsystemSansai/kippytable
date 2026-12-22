import { Droplet, Flame, Heart, Layers, Shield, Snowflake, Sword, Swords, TrendingDown, type LucideIcon } from "lucide-react";
import { CARDS, cardText, type Fx } from "@/lib/mage";

const ICON: Record<Fx["op"], LucideIcon> = { dmg: Sword, shield: Shield, heal: Heart, burn: Flame, draw: Layers, mana: Droplet, freeze: Snowflake, weak: TrendingDown };

/** A multi-hit attack shows crossed swords. */
const iconOf = (fx: Fx) => (fx.op === "dmg" && fx.times ? Swords : ICON[fx.op]);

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
      <span className="sk-art" aria-hidden><img src={`/kippy/game/skills/${id}.webp`} alt="" draggable={false} /></span>
      <span className="sk-cost" aria-hidden>{def.cost}</span>
      <span className="sk-name">{def.name}</span>
      <span className="sk-fx" aria-hidden>
        {def.fx.map((fx, i) => {
          const Icon = iconOf(fx);
          const bonus = fx.op === "dmg" ? fx.bonus : undefined;
          const If = bonus?.if === "burn" ? Flame : Snowflake;
          return (
            <span key={i} data-op={fx.op}>
              <Icon />
              {"v" in fx && fx.v && <b>{fx.v[level - 1]}{fx.op === "dmg" && fx.times ? `×${fx.times}` : ""}</b>}
              {bonus && <small>+{bonus.v[level - 1]}<If /></small>}
            </span>
          );
        })}
      </span>
      <span className="sk-lv" aria-hidden>{[1, 2, 3].map((k) => <i key={k} data-on={level >= k} />)}</span>
    </>
  );
  const common = { className: "skill", "data-el": def.el ?? "none", "data-size": size, title: text } as const;
  const label = `${def.name} ค่ามานา ${def.cost} เลเวล ${level} ${text}`;
  return onClick
    ? <button type="button" {...common} disabled={disabled} aria-label={label} onClick={onClick}>{body}</button>
    : <div {...common} role="group" aria-label={label}>{body}</div>;
}
