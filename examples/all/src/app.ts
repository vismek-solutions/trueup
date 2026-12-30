import { totalOf } from "./checkout/total.ts";
import { labelFor } from "./shelf/label.ts";

const [first = "bread", ...codes] = process.argv.slice(2);
if (first !== "apple" && first !== "bread" && first !== "cheese") {
  throw new Error("Say apple, bread or cheese, and then your discount codes.");
}

console.log(`on the shelf: ${labelFor(first)}`);
console.log(`you pay: ${(totalOf([first], codes) / 100).toFixed(2)}`);
