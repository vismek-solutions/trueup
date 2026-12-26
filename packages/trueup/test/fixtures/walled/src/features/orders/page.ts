import { orderLabel } from "../../data/label.ts";
import { lateLabel, lateOf } from "../../data/late.ts";
import { ordersOf } from "../../data/orders.ts";
import { vatOn } from "../../data/rates.ts";
import { idOf } from "../../data/shape.ts";
import { firstSummaryOf } from "../../data/summary.ts";
import teamsOf from "../../data/teams.ts";
import { euro, percent, totalOf } from "../../data/totals.ts";
import usersOf from "../../data/users.ts";

export const page = (user: string) => [
  ...ordersOf(user).map((row) => orderLabel(idOf(row))),
  ...usersOf(user).map(idOf),
  ...teamsOf(user).map(idOf),
  firstSummaryOf(user)?.id,
  euro(vatOn(totalOf(user))),
  percent(totalOf(user)),
];

export const latePage = async (user: string) => (await lateOf(user)).map(({ id }) => lateLabel(id));
