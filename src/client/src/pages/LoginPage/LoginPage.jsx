// Imports
import React, { useState } from "react";
import "./LoginPage.css";

export default function LoginPage({ onLogin, onGoToRegister, status, loginError }) {
  // Form input state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  
  // Validation error state
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  
  // Track if user has attempted to submit (to show errors only after submit)
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  // Validates email format using regex
  function validateEmail(emailValue) {
    const trimmedEmail = emailValue.trim();
    if (!trimmedEmail || trimmedEmail.length === 0) {
      return "Please Enter a Valid Email";
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return "Please Enter a Valid Email";
    }
    return "";
  }

  // Validates password (must be at least 1 character)
  function validatePassword(passwordValue) {
    if (!passwordValue || passwordValue.length === 0) {
      return "Please Enter a Valid Password";
    }
    return "";
  }

  // Handle backend login errors: displays error message below both input fields
  React.useEffect(() => {
    if (loginError) {
      setHasAttemptedSubmit(true);
      // Show error message below both fields
      setEmailError("Incorrect Information; Please Try Again");
      setPasswordError("Incorrect Information; Please Try Again");
    }
  }, [loginError]);

  // Handles form submission with validation
  function handleSubmit(e) {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    
    // Validate all fields
    const emailValidationError = validateEmail(email);
    const passwordValidationError = validatePassword(password);
    
    // Set error messages
    setEmailError(emailValidationError);
    setPasswordError(passwordValidationError);
    
    // Stop submission if any validation errors
    if (emailValidationError || passwordValidationError) {
      return;
    }
    
    // Clear errors before submitting
    setEmailError("");
    setPasswordError("");
    onLogin(email.trim(), password);
  }

  return (
    <div className="login-page">
      <div className="login-container">
        <div className="login-header">
          <img 
            src="/CodyMaverickLogo.jpeg" 
            alt="CM Finance" 
            className="login-logo"
          />
          <h1 className="login-title">CM Finance</h1>
          <p className="login-subtitle">Professional Market Intelligence</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form" noValidate>
          <div className="login-form-group">
            <label htmlFor="email" className="login-label">Email</label>
            <input
              id="email"
              type="text"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (emailError) setEmailError("");
              }}
              className={`login-input ${hasAttemptedSubmit && emailError ? "login-input--error" : ""}`}
            />
            {hasAttemptedSubmit && emailError && <span className="login-error">{emailError}</span>}
          </div>

          <div className="login-form-group">
            <label htmlFor="password" className="login-label">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Enter your password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (passwordError) setPasswordError("");
              }}
              className={`login-input ${hasAttemptedSubmit && passwordError ? "login-input--error" : ""}`}
            />
            {hasAttemptedSubmit && passwordError && <span className="login-error">{passwordError}</span>}
          </div>

          {/* Spacer to align buttons with register page */}
          <div className="login-form-spacer"></div>

          <button type="submit" className="login-btn login-btn--primary">
            Sign In
          </button>

          <button 
            type="button" 
            onClick={onGoToRegister}
            className="login-btn login-btn--secondary"
          >
            New to CM Finance? Create Account
          </button>
        </form>
      </div>
    </div>
  );
}
