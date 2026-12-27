import { useAuth } from "@/contexts/AuthContext";
import { motion } from "framer-motion";
import { User, ShieldAlert, Ban } from "lucide-react";
import PersonalDashboard from "@/components/dashboard/PersonalDashboard";
import ArtistDashboard from "@/components/dashboard/ArtistDashboard";
import OrganizerDashboard from "@/components/dashboard/OrganizerDashboard";
import DashboardLayout from "@/layouts/DashboardLayout";
import { ProfileCompletionNotice } from "@/components/dashboard/ProfileCompletionNotice";
import { ArtistFeePopup } from "@/components/dashboard/ArtistFeePopup";

const container = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { staggerChildren: 0.08 } },
};

const Dashboard = () => {
  const { user, accountStatus } = useAuth();

  if (!user) return null;

  if (accountStatus === "banned") {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Ban className="w-12 h-12 text-destructive mb-4" />
          <h2 className="text-xl font-bold mb-2">Account Banned</h2>
          <p className="text-muted-foreground text-sm max-w-md">Your account has been permanently banned. Contact support if you believe this is a mistake.</p>
        </div>
      </DashboardLayout>
    );
  }

  if (accountStatus === "suspended") {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <ShieldAlert className="w-12 h-12 text-accent-foreground mb-4" />
          <h2 className="text-xl font-bold mb-2">Account Suspended</h2>
          <p className="text-muted-foreground text-sm max-w-md">Your account has been temporarily suspended. Please contact support for more information.</p>
        </div>
      </DashboardLayout>
    );
  }

  const displayName = user.user_metadata?.full_name || user.user_metadata?.username || user.email?.split("@")[0] || "User";
  const accountType: string = user.user_metadata?.account_type || "personal";
  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const todayLabel = new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long" });
  const roleLabel = accountType === "artist" ? "Entertainer Account" : accountType === "organizer" ? "Organizer Account" : "Personal Account";

  return (
    <DashboardLayout>
      <motion.div variants={container} initial="hidden" animate="show" className="max-w-5xl mx-auto">
        {/* Welcome Header */}
        <motion.div
          className="mb-6 flex flex-wrap items-center justify-between gap-3"
          variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } }}
        >
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-orange-500 flex items-center justify-center shadow-lg shadow-primary/20 text-primary-foreground font-display font-bold text-lg">
              {displayName.charAt(0).toUpperCase() || <User className="w-5 h-5" />}
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{greeting} 👋</p>
              <h1 className="font-display text-xl sm:text-2xl font-bold leading-tight">{displayName}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="rounded-full border border-border/60 bg-muted/40 px-3 py-1 font-medium">{roleLabel}</span>
            <span className="hidden sm:inline rounded-full border border-border/60 px-3 py-1 text-muted-foreground">{todayLabel}</span>
          </div>
        </motion.div>

        <ArtistFeePopup />
        <ProfileCompletionNotice />
        {accountType === "artist" && <ArtistDashboard />}
        {accountType === "organizer" && <OrganizerDashboard />}
        {accountType !== "artist" && accountType !== "organizer" && <PersonalDashboard />}
      </motion.div>
    </DashboardLayout>
  );
};

export default Dashboard;
