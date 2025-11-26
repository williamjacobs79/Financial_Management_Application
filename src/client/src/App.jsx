// Imports
import { useEffect, useState } from "react";
import LoginPage from "./pages/LoginPage/LoginPage";
import RegisterPage from "./pages/RegisterPage/RegisterPage";
import ResearchPage from "./pages/ResearchPage/ResearchPage";
import HomePage from "./pages/HomePage/HomePage";
import PortfolioEditPage from "./pages/PortfolioEditPage/PortfolioEditPage";
import RiskProfilePage from "./pages/RiskProfilePage/RiskProfilePage";
import SharePortfolioPage from "./pages/SharePortfolioPage/SharePortfolioPage";
import NewsPage from "./pages/NewsPage/NewsPage";
import AboutPage from "./pages/AboutPage/AboutPage";
import AccountSettingsPage from "./pages/AccountSettingsPage/AccountSettingsPage";
import Sidebar from "./components/Sidebar/Sidebar";
import "./App.css";

export default function App() {
  // Application state
  const [page, setPage] = useState("login");
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("");

  // Restore user session on mount if token exists
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    fetch("/api/auth/me", {
      headers: { Authorization: "Bearer " + token },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data._id) {
          setUser(data);
          setStatus("Session restored");
          setPage("home");
        }
      })
      .catch(() => {});
  }, []);

  const [loginError, setLoginError] = useState("");

  // Handles user login authentication
  async function handleLogin(email, password) {
    setStatus("Logging in...");
    setLoginError("");

    // Send login request
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });

    const data = await res.json();

    // Handle login error
    if (!res.ok) {
      const errorMessage = data.message || "Login failed";
      setLoginError(errorMessage);
      setStatus("");
      return;
    }

    // Store token and update user state
    localStorage.setItem("token", data.token);
    setUser(data.user);
    setStatus("Logged in!");
    setLoginError("");
    setPage("home");
  }

  const [registrationError, setRegistrationError] = useState("");

  // Handles new user registration
  async function handleRegister(name, email, password) {
    setStatus("Registering...");
    setRegistrationError("");

    // Send registration request
    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await res.json();

    // Handle registration error
    if (!res.ok) {
      const errorMessage = data.message || "Registration failed";
      setRegistrationError(errorMessage);
      setStatus("");
      return;
    }

    // Store token and update user state
    localStorage.setItem("token", data.token);
    setUser(data.user);
    setStatus("Registered and logged in!");
    setRegistrationError("");
    setPage("home");
  }

  // Handles user logout
  function handleLogout() {
    localStorage.removeItem("token");
    setUser(null);
    setStatus("Logged out");
    setPage("login");
  }

  return (
    <div className="app-container">
      {/* Show login page when not authenticated */}
      {!user && page === "login" && (
        <LoginPage
          onLogin={handleLogin}
          onGoToRegister={() => {
            setPage("register");
            setLoginError("");
          }}
          status={status}
          loginError={loginError}
        />
      )}

      {/* Show register page when not authenticated */}
      {!user && page === "register" && (
        <RegisterPage
          onRegister={handleRegister}
          onGoToLogin={() => {
            setPage("login");
            setRegistrationError("");
          }}
          status={status}
          registrationError={registrationError}
        />
      )}

      {/* Show main application layout when authenticated */}
      {user && (
        <div className="main-layout">
          <Sidebar
            currentPage={page}
            onNavigate={setPage}
            user={user}
            onLogout={handleLogout}
          />
          
          {/* Render page based on current route */}
          <div className="content-area">
            {page === "home" && <HomePage user={user} />}
            {page === "research" && <ResearchPage />}
            {page === "portfolio-edit" && <PortfolioEditPage />}
            {page === "risk-profile" && <RiskProfilePage user={user} />}
            {page === "share-portfolio" && <SharePortfolioPage user={user} />}
            {page === "news" && <NewsPage user={user} />}
            {page === "about" && <AboutPage user={user} />}
            {page === "account-settings" && <AccountSettingsPage user={user} />}
          </div>
        </div>
      )}
    </div>
  );
}
