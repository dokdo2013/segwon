import * as React from "react";
import { AppShell, Button, Icon, Link, PageHeader, Text } from "@dokdo2013/hana-ui-react";
import { useRouter } from "../router";

const NAV_ITEMS = [
  { to: "/ranking", label: "전국 랭킹" },
  { to: "/about", label: "기준과 출처" },
  { to: "/terms", label: "이용약관" },
  { to: "/privacy", label: "개인정보처리방침" },
  { to: "/location", label: "위치정보 이용 안내" },
];

export function SubPageShell({
  title,
  subtitle,
  maxWidth = "narrow",
  children,
}: {
  title: string;
  subtitle?: string;
  maxWidth?: "narrow" | "wide";
  children: React.ReactNode;
}) {
  const { pathname, navigate } = useRouter();

  React.useEffect(() => {
    document.title = `${title} | 몇세권`;
  }, [title]);

  return (
    <AppShell
      maxWidth={maxWidth}
      bar={
        <AppShell.Bar
          start={
            <Button
              variant="ghost"
              size="sm"
              href="/"
              icon={<Icon name="arrow-left" size="sm" />}
              onClick={(e) => {
                e.preventDefault();
                navigate("/");
              }}
            >
              몇세권
            </Button>
          }
          end={
            <Link href="https://github.com/dokdo2013/segwon" target="_blank" rel="noopener noreferrer" variant="quiet">
              <Text variant="callout" color="secondary">
                GitHub
              </Text>
            </Link>
          }
        />
      }
    >
      <div className="sg-doc-stack">
        <PageHeader title={title} subtitle={subtitle} />
        {children}
        <nav className="sg-doc-footer" aria-label="문서 이동">
          {NAV_ITEMS.map((item) => {
            const active = pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                href={item.to}
                variant={active ? "underline" : "quiet"}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(item.to);
                }}
              >
                <Text variant="callout" color={active ? "primary" : "secondary"} weight={active ? "semibold" : "regular"}>
                  {item.label}
                </Text>
              </Link>
            );
          })}
          <Link href="https://github.com/dokdo2013/segwon/issues" target="_blank" rel="noopener noreferrer" variant="quiet">
            <Text variant="callout" color="secondary">
              오류 제보
            </Text>
          </Link>
        </nav>
      </div>
    </AppShell>
  );
}
