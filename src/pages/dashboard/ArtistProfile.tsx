import { useParams } from "react-router-dom";
import DashboardLayout from "@/layouts/DashboardLayout";
import ArtistProfileView from "@/components/artist/ArtistProfileView";

const ArtistProfile = () => {
  const { id } = useParams<{ id: string }>();
  return (
    <DashboardLayout>
      <ArtistProfileView artistId={id} inDashboard />
    </DashboardLayout>
  );
};

export default ArtistProfile;
