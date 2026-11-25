import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // My Orders and My Bookings live in the account area now. The query string is kept,
  // so payment returns (/bookings?returned=1&bookingId=…) still verify the payment.
  async redirects() {
    return [
      { source: "/orders", destination: "/profile/orders", permanent: false },
      { source: "/bookings", destination: "/profile/bookings", permanent: false },
      { source: "/shop", destination: "/products", permanent: false },
      // The old customer dashboard was replaced by My Account.
      { source: "/dashboard", destination: "/profile", permanent: false },
      { source: "/orders_old", destination: "/profile/orders", permanent: false },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "localhost",
        port: "5000",
        pathname: "/uploads/**",
      },
    ],
  },
};

export default nextConfig;
