import { displayIndianPhoneNumber, formatIndianPhoneNumber, isValidIndianPhoneNumber } from "../src/utils/phone";

describe("phone utils", () => {
  it("normalises to E.164", () => {
    expect(formatIndianPhoneNumber("98765 43210")).toBe("+919876543210");
    expect(formatIndianPhoneNumber("+91-98765-43210")).toBe("+919876543210");
    expect(formatIndianPhoneNumber("09876543210")).toBe("+919876543210");
  });

  it("validates Indian mobile numbers", () => {
    expect(isValidIndianPhoneNumber("9876543210")).toBe(true);
    expect(isValidIndianPhoneNumber("5876543210")).toBe(false);
    expect(isValidIndianPhoneNumber("98765")).toBe(false);
  });

  it("formats for display", () => {
    expect(displayIndianPhoneNumber("+919876543210")).toBe("+91 98765 43210");
    expect(displayIndianPhoneNumber(undefined)).toBe("");
  });
});
