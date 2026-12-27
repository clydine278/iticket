import { Navigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import ArtistDirectory from "@/components/artist/ArtistDirectory";
import { useAuth } from "@/contexts/AuthContext";

const BookArtist = () => {
  const { user, loading } = useAuth();
  // Signed-in people browse entertainers inside the app.
  if (!loading && user) return <Navigate to="/dashboard/hire-artist" replace />;
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Navbar />
      <main className="container flex-1 py-8">
        <ArtistDirectory linkBase="/artist" />
      </main>
      <Footer />
    </div>
  );
};

export default BookArtist;
