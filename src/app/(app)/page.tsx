import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function DashboardPage() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>You&apos;re in.</CardTitle>
          <CardDescription>
            Auth, sessions, and the security gate are wired up. The onboarding interview, dashboard,
            and daily plan are next.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          Once onboarding is built, this page becomes the daily dashboard — day counter, streak,
          today&apos;s mission, and module completion at a glance.
        </CardContent>
      </Card>
    </div>
  );
}
