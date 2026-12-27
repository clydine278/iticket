import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { useLocation, Link, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  LayoutDashboard, Compass, Trophy, Ticket, Medal, ShoppingBag, Receipt, User, LogOut, Sun, Moon,
  CalendarPlus, CalendarDays, BarChart3, Shield, ScanLine, Mic2, Inbox, Flag, ChevronsUpDown, Home,
  Search, QrCode, ArrowRight,
  type LucideIcon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import Logo from "@/components/Logo";
import { cn } from "@/lib/utils";
import { differenceInCalendarDays, format } from "date-fns";

interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
}
interface NavGroup {
  label: string;
  items: NavItem[];
}

const personalNav: NavGroup[] = [
  {
    label: "Discover",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
      { title: "Browse Events", url: "/dashboard/browse-events", icon: Compass },
      { title: "Challenges", url: "/dashboard/browse-challenges", icon: Trophy },
    ],
  },
  {
    label: "My stuff",
    items: [
      { title: "My Tickets", url: "/dashboard/tickets", icon: Ticket },
      { title: "My Challenges", url: "/dashboard/challenges", icon: Medal },
      { title: "Orders", url: "/dashboard/orders", icon: ShoppingBag },
      { title: "Transactions", url: "/dashboard/transactions", icon: Receipt },
    ],
  },
];

const artistNav: NavGroup[] = [
  {
    label: "Discover",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
      { title: "Browse Events", url: "/dashboard/browse-events", icon: Compass },
    ],
  },
  {
    label: "Work",
    items: [
      { title: "Booking Requests", url: "/dashboard/bookings", icon: Inbox },
      { title: "Analytics", url: "/dashboard/analytics", icon: BarChart3 },
      { title: "Transactions", url: "/dashboard/transactions", icon: Receipt },
    ],
  },
  {
    label: "Challenges",
    items: [
      { title: "Create Challenge", url: "/dashboard/create-challenge", icon: Flag },
      { title: "Challenge Submissions", url: "/dashboard/challenges", icon: Medal },
      { title: "Submissions", url: "/dashboard/submissions", icon: Trophy },
    ],
  },
  {
    label: "My stuff",
    items: [{ title: "My Tickets", url: "/dashboard/tickets", icon: Ticket }],
  },
];

const organizerNav: NavGroup[] = [
  {
    label: "Events",
    items: [
      { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
      { title: "Create Event", url: "/dashboard/create-event", icon: CalendarPlus },
      { title: "My Events", url: "/dashboard/events", icon: CalendarDays },
    ],
  },
  {
    label: "Talent",
    items: [
      { title: "Hire Entertainer", url: "/dashboard/hire-artist", icon: Mic2 },
      { title: "Bookings", url: "/dashboard/bookings", icon: Inbox },
    ],
  },
  {
    label: "Challenges",
    items: [
      { title: "Create Challenge", url: "/dashboard/create-challenge", icon: Flag },
      { title: "My Challenges", url: "/dashboard/challenges", icon: Medal },
      { title: "Submissions", url: "/dashboard/submissions", icon: Trophy },
    ],
  },
  {
    label: "Money",
    items: [
      { title: "Orders", url: "/dashboard/orders", icon: ShoppingBag },
      { title: "Transactions", url: "/dashboard/transactions", icon: Receipt },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = {
  artist: "Entertainer",
  organizer: "Organizer",
  personal: "Personal",
};

export function DashboardSidebar() {
  const { user, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { state, isMobile, setOpenMobile } = useSidebar();
  const collapsed = state === "collapsed" && !isMobile;
  const location = useLocation();
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState(false);
  const [isMod, setIsMod] = useState(false);
  const [badges, setBadges] = useState<Record<string, number>>({});
  const [nextUp, setNextUp] = useState<{ title: string; date: string; sub: string; to: string } | null>(null);

  const accountType: string = user?.user_metadata?.account_type || "personal";
  const displayName =
    user?.user_metadata?.full_name || user?.user_metadata?.username || user?.email?.split("@")[0] || "User";
  const initials = displayName
    .split(" ")
    .map((w: string) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;

  const groups = accountType === "artist" ? artistNav : accountType === "organizer" ? organizerNav : personalNav;

  const staffItems: (NavItem & { badge: string })[] = [];
  if (isAdmin || isMod) staffItems.push({ title: "Verify Tickets", url: "/verify-ticket", icon: ScanLine, badge: "Staff" });
  if (isAdmin) staffItems.push({ title: "Admin Panel", url: "/admin", icon: Shield, badge: "Admin" });

  const isActive = (path: string) => location.pathname === path;

  useEffect(() => {
    if (!user) {
      setIsAdmin(false);
      setIsMod(false);
      return;
    }
    Promise.all([
      supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }),
      supabase.rpc("has_role", { _user_id: user.id, _role: "moderator" }),
    ]).then(([adminRes, modRes]) => {
      setIsAdmin(Boolean(adminRes.data));
      setIsMod(Boolean(modRes.data));
    });
  }, [user]);

  // Live counts and the "next up" card.
  useEffect(() => {
    if (!user) return;
    const nowIso = new Date().toISOString();
    const load = async () => {
      if (accountType === "organizer") {
        const [{ count: pending }, { data: evs }] = await Promise.all([
          supabase.from("bookings").select("id", { count: "exact", head: true }).eq("organizer_id", user.id).eq("status", "accepted").neq("payment_status", "paid"),
          supabase.from("events").select("id, title, date, ticket_types(sold)").eq("organizer_id", user.id).gte("date", nowIso).order("date").limit(1),
        ]);
        setBadges({ "/dashboard/bookings": pending || 0 });
        const ev: any = evs?.[0];
        setNextUp(ev ? {
          title: ev.title, date: ev.date, to: `/dashboard/events`,
          sub: `${(ev.ticket_types || []).reduce((s: number, t: any) => s + Number(t.sold || 0), 0)} tickets sold`,
        } : null);
        return;
      }
      if (accountType === "artist") {
        const { count } = await supabase.from("bookings").select("id", { count: "exact", head: true }).eq("artist_id", user.id).eq("status", "pending");
        setBadges({ "/dashboard/bookings": count || 0 });
      }
      const { data: tix } = await supabase
        .from("orders")
        .select("id, used_at, events!inner(title, date)")
        .eq("user_id", user.id)
        .eq("status", "confirmed")
        .is("used_at", null)
        .gte("events.date", nowIso);
      const upcoming = ((tix as any[]) || []).sort((a, b) => +new Date(a.events.date) - +new Date(b.events.date));
      setBadges((b) => ({ ...b, "/dashboard/tickets": upcoming.length }));
      const first = upcoming[0];
      setNextUp(first ? {
        title: first.events.title, date: first.events.date, to: "/dashboard/tickets",
        sub: upcoming.filter((t) => t.events.title === first.events.title).length > 1
          ? `${upcoming.filter((t) => t.events.title === first.events.title).length} tickets`
          : "1 ticket",
      } : null);
    };
    load().catch(() => {});
  }, [user, accountType, location.pathname]);

  const primaryAction =
    accountType === "organizer"
      ? { label: "Create event", to: "/dashboard/create-event", icon: CalendarPlus }
      : accountType === "artist"
        ? { label: "Booking requests", to: "/dashboard/bookings", icon: Inbox }
        : { label: "Find events", to: "/dashboard/browse-events", icon: Search };

  const daysLabel = (iso: string) => {
    const d = differenceInCalendarDays(new Date(iso), new Date());
    return d <= 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`;
  };

  // Close the mobile drawer after navigating.
  useEffect(() => {
    if (isMobile) setOpenMobile(false);
  }, [location.pathname, isMobile, setOpenMobile]);

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  const NavLinkItem = ({ item, badge }: { item: NavItem; badge?: string }) => {
    const active = isActive(item.url);
    const count = badges[item.url] || 0;
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          asChild
          isActive={active}
          tooltip={item.title}
          className={cn(
            "relative h-11 overflow-visible rounded-lg pl-3 pr-2.5 text-[13.5px] font-medium text-sidebar-foreground/70 transition-colors",
            "hover:bg-sidebar-accent hover:text-sidebar-foreground",
            "data-[active=true]:bg-primary/10 data-[active=true]:text-primary data-[active=true]:font-semibold",
          )}
        >
          <Link to={item.url}>
            {active && !collapsed && <span className="absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-full bg-primary" />}
            <item.icon className="h-4 w-4 shrink-0" />
            <span className="flex-1 truncate">{item.title}</span>
            {count > 0 && !collapsed && !badge && (
              <span className={cn(
                "min-w-[20px] rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold tabular-nums",
                active ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary",
              )}>
                {count > 99 ? "99+" : count}
              </span>
            )}
            {count > 0 && collapsed && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" />}
            {badge && !collapsed && (
              <span className={cn(
                "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                badge === "Admin" ? "bg-primary/15 text-primary" : "bg-sidebar-accent text-sidebar-foreground/70",
              )}>
                {badge}
              </span>
            )}
          </Link>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  };

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-sidebar"
      style={{ "--sidebar-width": "250px", "--sidebar-width-icon": "3.5rem" } as React.CSSProperties}
    >
      <SidebarHeader className="flex h-14 flex-row items-center border-b border-sidebar-border/60 px-4 py-0">
        <Link to="/" className="group flex items-center" aria-label="iticket home">
          <Logo iconOnly={collapsed} markClassName="h-8 w-8 transition-transform group-hover:-rotate-3" />
        </Link>
      </SidebarHeader>

      <SidebarContent
        className={cn(
          "gap-0 px-3 py-4",
          // slim, theme-matching scrollbar
          "[scrollbar-width:thin] [scrollbar-color:hsl(var(--border))_transparent]",
          "[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border [&::-webkit-scrollbar-track]:bg-transparent",
        )}
      >
        <div className={cn("pb-2", collapsed && "flex justify-center")}>
          <Link
            to={primaryAction.to}
            title={primaryAction.label}
            className={cn(
              "flex h-9 items-center justify-center gap-2 rounded-lg bg-primary text-[13px] font-semibold text-primary-foreground shadow-sm shadow-primary/20 transition-all hover:brightness-110 active:scale-[0.98]",
              collapsed ? "w-9" : "w-full",
            )}
          >
            <primaryAction.icon className="h-4 w-4" />
            {!collapsed && primaryAction.label}
          </Link>
        </div>

        {groups.map((group) => (
          <SidebarGroup key={group.label} className="px-0 py-4">
            <SidebarGroupLabel className="mb-2 h-7 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/45">
              {group.label}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5">
                {group.items.map((item) => <NavLinkItem key={item.url + item.title} item={item} />)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {staffItems.length > 0 && (
          <SidebarGroup className="mt-3 border-t border-sidebar-border/60 px-0 pt-5">
            <SidebarGroupLabel className="mb-2 h-7 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/45">
              Staff
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className="gap-1.5">
                {staffItems.map((item) => <NavLinkItem key={item.url} item={item} badge={item.badge} />)}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {nextUp && !collapsed && (
          <Link
            to={nextUp.to}
            className="group mt-auto block rounded-xl border border-sidebar-border bg-gradient-to-br from-primary/10 to-transparent p-3 transition-colors hover:border-primary/40"
          >
            <p className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">
              Next up <span className="normal-case tracking-normal text-sidebar-foreground/60">{daysLabel(nextUp.date)}</span>
            </p>
            <p className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-snug">{nextUp.title}</p>
            <p className="mt-0.5 text-[11px] text-sidebar-foreground/60">
              {format(new Date(nextUp.date), "EEE d MMM · h:mm a")} · {nextUp.sub}
            </p>
            <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary">
              {accountType === "organizer" ? <>Manage event</> : <><QrCode className="h-3.5 w-3.5" /> Show ticket</>}
              <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        )}
      </SidebarContent>

      <SidebarFooter className={cn("flex-row items-center gap-1 border-t border-sidebar-border/60 p-2", collapsed && "flex-col")}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 text-left transition-colors hover:bg-sidebar-accent",
                collapsed && "justify-center",
              )}
            >
              <Avatar className="h-8 w-8 rounded-lg">
                {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
                <AvatarFallback className="rounded-lg bg-primary/15 text-xs font-bold text-primary">{initials}</AvatarFallback>
              </Avatar>
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{displayName}</span>
                    <span className="block truncate text-[11px] text-sidebar-foreground/55">
                      {ROLE_LABEL[accountType] || "Personal"} account
                    </span>
                  </span>
                  <ChevronsUpDown className="h-4 w-4 shrink-0 text-sidebar-foreground/45" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side={collapsed ? "right" : "top"} align="start" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="truncate text-sm font-semibold">{displayName}</p>
              <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/dashboard/profile"><User className="mr-2 h-4 w-4" /> Profile</Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/"><Home className="mr-2 h-4 w-4" /> Back to website</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onClick={toggleTheme}>
              {theme === "light" ? <Moon className="mr-2 h-4 w-4" /> : <Sun className="mr-2 h-4 w-4" />}
              {theme === "light" ? "Dark mode" : "Light mode"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleSignOut} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <button
          onClick={toggleTheme}
          title={theme === "light" ? "Dark mode" : "Light mode"}
          aria-label="Toggle theme"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sidebar-foreground/60 transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
        >
          {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </SidebarFooter>
    </Sidebar>
  );
}
