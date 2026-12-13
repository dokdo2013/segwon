import { Avatar } from "@dokdo2013/hana-ui-react";
import { BRAND_UI } from "../brand-ui";

export function BrandAvatar({ id, name, size = "sm" }: { id: string; name: string; size?: "xs" | "sm" | "md" }) {
  const ui = BRAND_UI[id];
  const src = ui?.logo ? `/logos/${id}.png` : undefined;
  return <Avatar src={src} name={name} size={size} fallback={ui?.mono} />;
}
