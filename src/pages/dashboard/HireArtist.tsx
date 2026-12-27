import DashboardLayout from "@/layouts/DashboardLayout";
import ArtistDirectory from "@/components/artist/ArtistDirectory";

const HireArtist = () => (
  <DashboardLayout>
    <ArtistDirectory linkBase="/dashboard/artist" />
  </DashboardLayout>
);

export default HireArtist;
