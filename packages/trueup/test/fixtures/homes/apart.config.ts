import colocated from "./colocated.config.ts";

export default { ...colocated, isolate: [{ siblings: "src/*" }] };
