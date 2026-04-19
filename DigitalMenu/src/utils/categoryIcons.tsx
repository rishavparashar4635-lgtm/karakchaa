import type { JSX } from "react";
import type { IconType } from "react-icons";
import { BiDrink } from "react-icons/bi";
import {
  FaRegStar,
  FaBurger,
  FaPizzaSlice,
  FaMugHot,
  FaIceCream,
  FaGlassWater,
  FaCookieBite,
  FaCakeCandles,
  FaBowlFood,
  FaFishFins,
  FaLeaf,
  FaBreadSlice,
  FaDrumstickBite,
} from "react-icons/fa6";
import { GiFrenchFries, GiNoodles, GiTeapot } from "react-icons/gi";
import { MdSoupKitchen } from "react-icons/md";
import { TbCup } from "react-icons/tb";
import { Salad, UtensilsCrossed } from "lucide-react";
import { GiSandwich } from "react-icons/gi";

const normalize = (value: string) => value.trim().toLowerCase();

const iconByName: Record<string, IconType> = {
  all: FaRegStar,
  burger: FaBurger,
  fries: GiFrenchFries,
  sandwich: FaBreadSlice,
  pizza: FaPizzaSlice,
  chaa: GiTeapot,
  tea: GiTeapot,
  coffee: FaMugHot,
  "ice-tea": TbCup,
  momo: FaBowlFood,
  pasta: GiNoodles,
  shake: FaIceCream,
  soda: FaGlassWater,
  drinks: FaGlassWater,
  beverages: FaGlassWater,
  maggie: GiNoodles,
  noodles: GiNoodles,
  snack: FaCookieBite,
  snacks: FaCookieBite,
  "instant-snack": FaCookieBite,
  dessert: FaCakeCandles,
  desserts: FaCakeCandles,
  soup: MdSoupKitchen,
  soups: MdSoupKitchen,
  starters: FaBowlFood,
  starter: FaBowlFood,
  meals: FaBowlFood,
  meal: FaBowlFood,
  breads: FaBreadSlice,
  bread: FaBreadSlice,
  veg: FaLeaf,
  chicken: FaDrumstickBite,
  fish: FaFishFins,
} as const;

const renderIcon = (key: string, size: number) => {
  const Icon = iconByName[key] || FaRegStar;
  return <Icon size={size} />;
}

export const getCategoryIcon = (category: string, size = 20): JSX.Element => {
  const key = normalize(category);

  // Explicit user-preferred icon rules
  if (
    key === "sandwich" ||
    key === "sandwhich" ||
    key === "sandwiches" ||
    key === "sandwhiches"
  ) {
    return <GiSandwich size={size} />;
  }
  if (key === "pasta") return <UtensilsCrossed size={size} />;
  if (key === "momo" || key === "momos") return <Salad size={size} />;
  if (key === "shake" || key === "shakes") return <BiDrink size={size} />;

  const exact: Record<string, string> = {
    all: "all",
    burger: "burger",
    burgers: "burger",
    fries: "fries",
    sandwich: "sandwich",
    sandwiches: "sandwich",
    sandwhich: "sandwich",
    sandwhiches: "sandwich",
    pizza: "pizza",
    chaa: "chaa",
    tea: "tea",
    coffee: "coffee",
    "ice-tea": "ice-tea",
    momo: "momo",
    momos: "momo",
    pasta: "pasta",
    shake: "shake",
    shakes: "shake",
    soda: "soda",
    drinks: "drinks",
    beverages: "beverages",
    maggie: "maggie",
    noodles: "noodles",
    snack: "snack",
    snacks: "snacks",
    "instant-snack": "instant-snack",
    dessert: "dessert",
    desserts: "desserts",
    soup: "soup",
    soups: "soups",
    starters: "starters",
    starter: "starter",
    meals: "meals",
    meal: "meal",
    breads: "breads",
    bread: "bread",
    veg: "veg",
    chicken: "chicken",
    fish: "fish",
  };
  if (exact[key]) return renderIcon(exact[key], size);

  if (key.includes("burger")) return renderIcon("burger", size);
  if (key.includes("pizza")) return renderIcon("pizza", size);
  if (key.includes("fries")) return renderIcon("fries", size);
  if (key.includes("sandwich") || key.includes("sandwhich") || key.includes("bread"))
    return renderIcon("sandwich", size);
  if (key.includes("coffee")) return renderIcon("coffee", size);
  if (key.includes("tea") || key.includes("chaa")) return renderIcon("tea", size);
  if (key.includes("momo")) return renderIcon("momo", size);
  if (key.includes("pasta")) return renderIcon("pasta", size);
  if (
    key.includes("drink") ||
    key.includes("beverage") ||
    key.includes("juice") ||
    key.includes("shake") ||
    key.includes("soda")
  )
    return key.includes("shake") ? renderIcon("shake", size) : renderIcon("soda", size);
  if (key.includes("soup")) return renderIcon("soup", size);
  if (key.includes("dessert") || key.includes("cake") || key.includes("sweet"))
    return renderIcon("dessert", size);
  if (key.includes("ice")) return renderIcon("ice-tea", size);
  if (key.includes("snack")) return renderIcon("snack", size);
  if (key.includes("starter")) return renderIcon("starters", size);
  if (key.includes("meal") || key.includes("main")) return renderIcon("meals", size);
  if (key.includes("maggie") || key.includes("noodle") || key.includes("pasta"))
    return renderIcon("noodles", size);

  const fallbackIcons = [
    "all",
    "momo",
    "snack",
    "pizza",
    "coffee",
    "soda",
    "dessert",
    "burger",
    "sandwich",
    "fries",
    "soup",
  ];
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return renderIcon(fallbackIcons[hash % fallbackIcons.length], size);
};
