import { Navigate, useParams } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ArtistProfileView from "@/components/artist/ArtistProfileView";
import { useAuth } from "@/contexts/AuthContext";

const ArtistDetail = () => {
  const { artistId } = useParams<{ artistId: string }>();
  const { user, loading } = useAuth();
  // Signed-in people see the profile inside the app.
  if (!loading && user && artistId) return <Navigate to={`/dashboard/artist/${artistId}`} replace />;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="container flex-1 py-6 sm:py-8">
        <ArtistProfileView artistId={artistId} />
      </main>
      <Footer />
    </div>
  );
};

export default ArtistDetail;
