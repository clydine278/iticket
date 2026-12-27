import { Navigate, useParams } from "react-router-dom";

/** Old checkout URL: send people to the real in-app checkout for the event. */
const Checkout = () => {
  const { id } = useParams();
  return <Navigate to={id ? `/dashboard/event/${id}` : "/buy-tickets"} replace />;
};

export default Checkout;
