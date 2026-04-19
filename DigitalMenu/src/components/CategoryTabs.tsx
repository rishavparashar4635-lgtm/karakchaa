import { Sparkles } from "lucide-react";
import { getCategoryIcon } from "../utils/categoryIcons";

type CategoryTabsProps = {
  categories: string[];
  active: string;
  onChange: (category: string) => void;
};

export default function CategoryTabs({
  categories,
  active,
  onChange,
}: CategoryTabsProps) {
  return (
    <div className="tabs">
      {categories.map((c: string) => (
       <button
  key={c}
  className={`tabBtn ${active === c ? "tabBtnActive" : ""}`}
  onClick={() => onChange(c)}
  type="button"
>
  <span className="tabIcon">
    {c === "All" ? <Sparkles size={18} /> : getCategoryIcon(c, 18)}
  </span>

  <span className="tabLabel">{c}</span>
</button>

      ))}
    </div>
  );
}