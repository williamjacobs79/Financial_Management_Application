// Imports
import React, { useState } from "react";
import "./RegisterPage.css";

export default function RegisterPage({ onRegister, onGoToLogin, status, registrationError }) {
  // Form input state
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  
  // Validation error state
  const [nameError, setNameError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  
  // Track if user has attempted to submit (to show errors only after submit)
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);

  // Validates full name (must be at least 1 character after trimming)
  function validateName(nameValue) {
    const trimmedName = nameValue.trim();
    if (!trimmedName || trimmedName.length === 0) {
      return "Please Enter a Valid Full Name";
    }
    if (trimmedName.length < 1) {
      return "Please Enter a Valid Full Name";
    }
    return "";
  }

  // Validates email format using regex
  function validateEmail(emailValue) {
    const trimmedEmail = emailValue.trim();
    if (!trimmedEmail || trimmedEmail.length === 0) {
      return "Please Enter a Valid Email";
    }
    // Basic email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      return "Please Enter a Valid Email";
    }
    return "";
  }

  // Validates password (must be at least 6 characters)
  function validatePassword(passwordValue) {
    if (!passwordValue || passwordValue.length === 0) {
      return "Please Enter a Valid Password";
    }
    // Password must be at least 6 characters
    if (passwordValue.length < 6) {
      return "Please Enter a Valid Password";
    }
    return "";
  }

  // Handle backend registration errors (like email already exists)
  React.useEffect(() => {
    if (registrationError) {
      setHasAttemptedSubmit(true);
      // Check if it's an email duplicate error
      if (registrationError.toLowerCase().includes("already exists") || 
          registrationError.toLowerCase().includes("user already")) {
        setEmailError("Please Enter a New Email - Account Already Exists");
      } else {
        // For other errors, show as general status
        setEmailError("");
      }
    }
  }, [registrationError]);

  // Handles form submission with validation
  function handleSubmit(e) {
    e.preventDefault();
    setHasAttemptedSubmit(true);
    
    // Validate all fields
    const nameValidationError = validateName(name);
    const emailValidationError = validateEmail(email);
    const passwordValidationError = validatePassword(password);
    
    // Set error messages
    setNameError(nameValidationError);
    setEmailError(emailValidationError);
    setPasswordError(passwordValidationError);
    
    // Stop submission if any validation errors
    if (nameValidationError || emailValidationError || passwordValidationError) {
      return;
    }
    
    // Submit registration with trimmed values
    onRegister(name.trim(), email.trim(), password);
  }

  return (
    <div className="register-page">
      <div className="register-container">
        <div className="register-header">
          <img 
            src="/CodyMaverickLogo.jpeg" 
            alt="CM Finance" 
            className="register-logo"
          />
          <h1 className="register-title">CM Finance</h1>
          <p className="register-subtitle">Create Your Account</p>
        </div>

        <form onSubmit={handleSubmit} className="register-form" noValidate>
          <div className="register-form-group">
            <label htmlFor="name" className="register-label">
              Full Name
            </label>
            <input
              id="name"
              type="text"
              placeholder="Enter your full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`register-input ${hasAttemptedSubmit && nameError ? "register-input--error" : ""}`}
            />
            {hasAttemptedSubmit && nameError && <span className="register-error">{nameError}</span>}
          </div>

          <div className="register-form-group">
            <label htmlFor="email" className="register-label">Email</label>
            <input
              id="email"
              type="text"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`register-input ${hasAttemptedSubmit && emailError ? "register-input--error" : ""}`}
            />
            {hasAttemptedSubmit && emailError && <span className="register-error">{emailError}</span>}
          </div>

          <div className="register-form-group">
            <label htmlFor="password" className="register-label">Password</label>
            <input
              id="password"
              type="password"
              placeholder="Create a password (minimum 6 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`register-input ${hasAttemptedSubmit && passwordError ? "register-input--error" : ""}`}
            />
            {hasAttemptedSubmit && passwordError && <span className="register-error">{passwordError}</span>}
          </div>

          <button type="submit" className="register-btn register-btn--primary">
            Create Account
          </button>

          {status && <p className="register-status">{status}</p>}

          <button 
            type="button" 
            onClick={onGoToLogin}
            className="register-btn register-btn--secondary"
          >
            Already have an account? Sign In
          </button>
        </form>
      </div>
    </div>
  );
}
