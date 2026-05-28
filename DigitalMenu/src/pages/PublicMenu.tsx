import { useMemo, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { fetchDigitalMenuProducts } from "../features/DigitalMenuSlice";

import CategoryTabs from "../components/CategoryTabs";
import MenuCard from "../components/MenuCard";
import CartDrawer from "../components/CartDrawer";
import { useCart } from "../context/CartContext";
import type { MenuNavState, RestoreCartFormState, RestoreCartLineState } from "../types/cartRestore";

import { Search, ShoppingBag, ChevronRight } from "lucide-react";

import { Sparkles } from "lucide-react";
import { getCategoryIcon } from "../utils/categoryIcons";


export default function PublicMenu() {
  const location = useLocation();
  const navigate = useNavigate();

  const dispatch = useAppDispatch();

  const backendProducts = useAppSelector(
    (state) => state.digitalMenu.products
  );

  useEffect(() => {
    dispatch(fetchDigitalMenuProducts());
  }, [dispatch]);

  useEffect(() => {
    const st = location.state as MenuNavState | null;
    if (st?.openCart) {
      if (st.restoreCartForm || (st.restoreCartLines && st.restoreCartLines.length > 0)) {
        setCartRestore({
          form: st.restoreCartForm ?? {
            name: "",
            phone: "",
            table: "",
            notes: "",
            orderType: "dinein",
          },
          lines: st.restoreCartLines ?? [],
        });
      }
      setCartOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);


 

 type MenuItemType = {
  id: string;
  name: string;
  price: number;
  category: string;
  image?: string;
  description: string;
  veg: boolean;
  available: boolean;
};
const normalizeCategory = (category?: string) => {
  if (!category) return "Other";
  return category.charAt(0).toUpperCase() + category.slice(1).toLowerCase();
};
const isPackagingCategory = (category?: string) => {
  if (!category) return false;
  return category.trim().toLowerCase() === "packaging";
};
const MENU: MenuItemType[] = useMemo(() => {

  return backendProducts
    .filter((product) => !isPackagingCategory(product.category))
    .map((product): MenuItemType => ({

    id: product._id ?? "",

    name: product.name ?? "",

    price: product.price ?? 0,

    category: normalizeCategory(product.category),

  image: product.image ?? "",

    description: "",

    veg: product.isVeg ?? true, 

    available: product.isAvailable ?? true,

    }));

}, [backendProducts]);

const searchItems = useMemo(() => {
  return MENU.map(item => item.name);
}, [MENU]);
 

  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState("All");
  const [vegOnly, setVegOnly] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartRestore, setCartRestore] = useState<{
    form: RestoreCartFormState;
    lines: RestoreCartLineState[];
  } | null>(null);
  const [placeholderIndex, setPlaceholderIndex] = useState(0);
const [pinSearchBar, setPinSearchBar] = useState(false);
const [stickySpacerHeight, setStickySpacerHeight] = useState(0);
const brandHeaderRef = useRef<HTMLDivElement | null>(null);
const stickyTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (cartOpen)
      document.body.style.overflow = "hidden";
    else
      document.body.style.overflow = "auto";

    return () => {
      document.body.style.overflow = "auto";
    };
  }, [cartOpen]);

useEffect(() => {

  if (searchItems.length === 0) return;

  const interval = setInterval(() => {
    setPlaceholderIndex(prev =>
      (prev + 1) % searchItems.length
    );
  }, 2000);

  return () => clearInterval(interval);

}, [searchItems]);

useEffect(() => {
  const updatePinnedState = () => {
    const brandEl = brandHeaderRef.current;
    const stickyEl = stickyTopRef.current;
    if (!brandEl || !stickyEl) return;

    const shouldPin = brandEl.getBoundingClientRect().bottom <= 0;
    setPinSearchBar(shouldPin);
    setStickySpacerHeight(shouldPin ? stickyEl.offsetHeight : 0);
  };

  updatePinnedState();
  window.addEventListener("scroll", updatePinnedState, { passive: true });
  window.addEventListener("resize", updatePinnedState);
  return () => {
    window.removeEventListener("scroll", updatePinnedState);
    window.removeEventListener("resize", updatePinnedState);
  };
}, []);



  const { totalQty, subtotal } = useCart();



  const categories = useMemo(() => {

    const unique = Array.from(
      new Set(MENU.map(item => item.category))
    );

    return ["All", ...unique];

  }, [MENU]);


 
  const filtered = useMemo(() => {

    const q = query.trim().toLowerCase();

    return MENU.filter(item => {

      const matchesCategory =
        activeCat === "All" ||
        item.category === activeCat;

      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.description &&
          item.description.toLowerCase().includes(q));

      const matchesVeg =
        !vegOnly || item.veg === true;

      return (
        matchesCategory &&
        matchesSearch &&
        matchesVeg
      );

    });

  }, [MENU, query, activeCat, vegOnly]);




  return (

<div className="menuContainer">

  <div className="bgOrbs">
    <div className="orb orb1"></div>
    <div className="orb orb2"></div>
    <div className="orb orb3"></div>
  </div>


  <div className="menuPage">



    <div ref={brandHeaderRef} className="container topBrandHeader">
      <header className="topHeader">

        <div className="brandBlock">
          <div className="brandName">
            Karakchaa
          </div>
          <div className="brandSub">
            Digital Menu
          </div>
        </div>


        <div className="headerRight">

          <label className="vegToggle">

            <input
              type="checkbox"
              checked={vegOnly}
              onChange={(e) =>
                setVegOnly(e.target.checked)
              }
            />

            <span className="vegSlider"></span>

            <span className="vegLabel">
              Veg
            </span>

          </label>


          <button
            className="cartIconBtn"
            onClick={() => setCartOpen(true)}
          >

            <ShoppingBag size={20} />

            <span className="cartIconBadge">
              {totalQty}
            </span>

          </button>

        </div>

      </header>
    </div>

    <div
      ref={stickyTopRef}
      className={`stickyTop ${pinSearchBar ? "stickyTopPinned" : ""}`}
    >
      <div className="container stickyInner">
        <div className="searchWrap">

          <Search size={18} />

          <input
            className="searchInput"
           placeholder={
  query
    ? "Search menu..."
    : `Search ${searchItems[placeholderIndex] || "menu"}...`
}
            value={query}
            onChange={(e) =>
              setQuery(e.target.value)
            }
          />

        </div>



        <CategoryTabs
          categories={categories}
          active={activeCat}
          onChange={setActiveCat}
        />
      </div>
    </div>
    {pinSearchBar && <div style={{ height: stickySpacerHeight }} />}




    <div className="menuScrollArea">

      <div className="container">


        {activeCat === "All" ? (

          categories
            .filter(cat => cat !== "All")
            .map(category => {

              const categoryItems =
                filtered.filter(
                  item => item.category === category
                );

              if (categoryItems.length === 0)
                return null;


              return (

                <div
                  key={category}
                  className="categoryBlock"
                >

                  <div className="sectionTitleWithIcon">

                    <span className="catIcon">
                      {getCategoryIcon(category, 20)}
                    </span>

                    <span>{category}</span>

                  </div>


                  <div className="listGrid">

                    {categoryItems.map(item => (

                      <MenuCard
                        key={item.id}
                        item={item}
                      />

                    ))}

                  </div>

                </div>

              );

            })

        ) : (

          <div className="categoryBlock">

            <div className="sectionTitle">

              <span className="sectionTitleIcon">
                {activeCat === "All" ? <Sparkles size={20} /> : getCategoryIcon(activeCat, 20)}
              </span>

              <span>
                {activeCat}
              </span>

            </div>


            <div className="listGrid">

              {filtered.map(item => (

                <MenuCard
                  key={item.id}
                  item={item}
                />

              ))}

            </div>

          </div>

        )}


        <div className="footerHint">
          Powered by Karakchaa • Digital Menu
        </div>

      </div>

    </div>




    {!cartOpen && (

      <button
        className="bottomCartBar"
        onClick={() => setCartOpen(true)}
        type="button"
      >

        <div className="bottomCartLeft">

          <div className="bottomCartMiniIcon">
            <ShoppingBag size={20} />
          </div>

          <div className="bottomCartText">

            <div className="bottomCartCount">
              {totalQty} items
            </div>

            <div className="bottomCartAmount">
              ₹{subtotal}
            </div>

          </div>

        </div>


        <div className="bottomCartRight">

          View Cart

          <ChevronRight size={20} />

        </div>

      </button>

    )}


    <CartDrawer
      open={cartOpen}
      onClose={() => setCartOpen(false)}
      restore={cartRestore}
      onRestoreConsumed={() => setCartRestore(null)}
    />


  </div>

</div>

  );

}