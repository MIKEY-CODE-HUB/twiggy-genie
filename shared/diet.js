export function allowsDiet(dish, diet) {
  switch (diet) {
    case "veg":
      return dish.veg_type === "veg";
    case "jain":
      return dish.veg_type === "veg" && dish.jain_friendly;
    case "eggetarian":
      return ["veg", "egg"].includes(dish.veg_type);
    case "nonveg":
      return ["veg", "egg", "nonveg"].includes(dish.veg_type);
    default:
      return false;
  }
}
