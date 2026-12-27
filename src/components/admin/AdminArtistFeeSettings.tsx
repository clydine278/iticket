import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Trophy, Sparkles, DollarSign, Loader2, Save, Info } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";

export const AdminArtistFeeSettings = () => {
  const { user } = useAuth();
  const [artistFee, setArtistFee] = useState<number>(10000);
  const [challengeEntryFee, setChallengeEntryFee] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchSettings();
  }, []);

  const fetchSettings = async () => {
    try {
      const { data: feeData, error } = await supabase
        .from("app_settings")
        .select("key, value")
        .in("key", ["artist_fee_amount", "artist_fee", "challenge_entry_fee"]);
      if (error) throw error;

      const get = (k: string) => {
        const row = (feeData || []).find((s: any) => s.key === k);
        const n = row ? Number(row.value) : NaN;
        return Number.isFinite(n) ? n : undefined;
      };
      // Checkout charges artist_fee_amount first, so show that one.
      setArtistFee(get("artist_fee_amount") ?? get("artist_fee") ?? 1000);
      setChallengeEntryFee(get("challenge_entry_fee") ?? 0);
      return { artist: get("artist_fee_amount"), challenge: get("challenge_entry_fee") };
    } catch (err) {
      console.error("Error fetching settings:", err);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    const artist = Math.max(0, Math.round(Number(artistFee) || 0));
    const challenge = Math.max(0, Math.round(Number(challengeEntryFee) || 0));
    setSaving(true);
    try {
      // Admins can write app_settings directly (RLS: "Admins can manage settings").
      const now = new Date().toISOString();
      const rows = [
        { key: "artist_fee_amount", value: String(artist), updated_at: now },
        { key: "artist_fee", value: String(artist), updated_at: now },
        { key: "challenge_entry_fee", value: String(challenge), updated_at: now },
      ];
      const { error: upErr } = await supabase.from("app_settings").upsert(rows, { onConflict: "key" });

      if (upErr) {
        // Fall back to the admin edge function.
        const { data: session } = await supabase.auth.getSession();
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-actions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.session?.access_token}` },
          body: JSON.stringify({ action: "update_fees", artistFee: artist, challengeEntryFee: challenge }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || upErr.message || "Failed to update fees");
      }

      // Read back so we only say "saved" when the database really has it.
      const saved = await fetchSettings();
      if (!saved || saved.artist !== artist || saved.challenge !== challenge) {
        throw new Error("The new fees did not save. Check that your account has the admin role.");
      }

      toast({
        title: "Settings saved!",
        description: `Artist: ₦${artist.toLocaleString()}, Challenge: ₦${challenge.toLocaleString()}`,
      });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="animate-spin" /></div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <h2 className="text-2xl font-bold">Fee Settings</h2>
      
      {/* Artist Verification Fee */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Sparkles className="w-5 h-5 text-primary" />
            Artist Verification Fee
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Amount (₦)</Label>
            <Input 
              type="number"
              min="0"
              step="100"
              value={artistFee}
              onChange={(e) => setArtistFee(Number(e.target.value))}
              placeholder="10000"
            />
            <p className="text-sm text-muted-foreground">
              Fee artists pay to get verified badge
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Challenge Entry Fee */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Trophy className="w-5 h-5 text-amber-500" />
            Challenge Entry Fee
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Standard Entry Fee (₦)</Label>
            <Input 
              type="number"
              min="0"
              step="100"
              value={challengeEntryFee}
              onChange={(e) => setChallengeEntryFee(Number(e.target.value))}
              placeholder="0 for free"
            />
            <p className="text-sm text-muted-foreground">
              {challengeEntryFee === 0 
                ? "All challenges are FREE to enter" 
                : `All challenges require ₦${challengeEntryFee.toLocaleString()} to join`}
            </p>
          </div>
          
          <div className="p-4 bg-muted rounded-lg">
            <div className="flex items-start gap-3">
              <Info className="w-5 h-5 text-blue-500 mt-0.5" />
              <div>
                <p className="font-medium">Current Challenge Setting</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {challengeEntryFee === 0 ? (
                    <span className="text-green-600 font-medium">Free entry for all challenges</span>
                  ) : (
                    <span>Entry fee: <span className="font-bold text-amber-600">₦{challengeEntryFee.toLocaleString()}</span></span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Button 
        onClick={handleSave} 
        disabled={saving}
        className="w-full gap-2"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        Save All Settings
      </Button>
    </div>
  );
};