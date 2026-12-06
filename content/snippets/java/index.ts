import { mainClass, println } from "./main-class";
import {
  doubleArithmetic,
  doubleToInt,
  doubleVariable,
  floatVariable,
  intArithmetic,
  intParseString,
  intToDouble,
  intVariable,
} from "./variables-math";
import {
  printfFloatPad,
  printfFloatPrecision,
  printfPadLeft,
  printfPadRight,
  printfPadZero,
  stringFormatPad,
} from "./printf";

export const mainClassBundle = [mainClass, println] as const;

export const variablesAndMath = [
  intVariable,
  intArithmetic,
  intParseString,
  doubleVariable,
  floatVariable,
  doubleArithmetic,
  intToDouble,
  doubleToInt,
] as const;

export const PrintfSnippetBundle = [
  printfPadLeft,
  printfPadRight,
  printfPadZero,
  printfFloatPrecision,
  printfFloatPad,
  stringFormatPad,
] as const;
