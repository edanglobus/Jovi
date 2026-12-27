// What the job of the phone test must be worth after the close. The cents are worked out by hand and
// not with the app's code, so a wrong split can't agree with itself.

/** Typed on the phone. */
export const price = "245.57";

/** 40% of $245.57 is 9822.8 cents: the tech keeps $98.23 and hands over the rest of the cash. */
export const expected = {
  status: "done",
  money: {
    amountCents: 24557,
    paymentMethod: "cash",
    paidTo: "tech",
    techPercent: 40,
    techCutCents: 9823,
    businessCutCents: 14734,
  },
  balanceCents: -14734,
};

/** The same money as the phone shows it. */
export const shown = { pays: "$245.57", keeps: "$98.23", gives: "$147.34" };

/** Each thing the API answers that is not as expected; empty when all is right. */
export function closeProblems(answered, wanted = expected, path = "") {
  return Object.entries(wanted).flatMap(([key, value]) => {
    const name = `${path}${key}`;
    const answer = answered?.[key];
    if (typeof value === "object") return closeProblems(answer, value, `${name}.`);
    return answer === value ? [] : [`${name} is ${answer}, not ${value}`];
  });
}
