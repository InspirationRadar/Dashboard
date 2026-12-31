import competitions from "../assets/illustrations/competitions.webp";
import community from "../assets/illustrations/community.webp";
import personalization from "../assets/illustrations/personalization.webp";
import gamification from "../assets/illustrations/gamification.webp";
import ux from "../assets/illustrations/ux.webp";
import wellbeing from "../assets/illustrations/wellbeing.webp";
import technology from "../assets/illustrations/technology.webp";
import payments from "../assets/illustrations/payments.webp";
import general from "../assets/illustrations/general.webp";

const illustrations = { competitions, community, personalization, gamification, ux, wellbeing, technology, payments, general };
// Original, category-specific AI illustrations bundled with the app, not actual product screenshots.
export function illustrationForCategory(category: string) {
  const match=category.toLocaleLowerCase("cs-CZ");
  const key = /soutěž|turnaj|survivor|tipovací|predikční|fantasy/.test(match) ? "competitions"
    : /komunit|sociální|fanouškov/.test(match) ? "community"
    : /personalizac|statistik/.test(match) ? "personalization"
    : /gamifikac|výzv|sběratel|bonus|věrnost/.test(match) ? "gamification"
    : /ux|ui|rozhraní|uživatelsk/.test(match) ? "ux"
    : /zodpovědn|odpovědn|bezpečí|wellbeing/.test(match) ? "wellbeing"
    : /technologi|umělá inteligence|automatizac/.test(match) ? "technology"
    : /platb|peněženk/.test(match) ? "payments"
    : "general";
  return illustrations[key];
}
