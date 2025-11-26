// Import
import "./AboutPage.css";

export default function AboutPage({ user }) {
  return (
    <div className="about-page">
      <div className="about-container">
        <div className="about-header">
          <div className="about-header-left">
            <h1 className="about-title">About</h1>
            <p className="about-subtitle">
              A Software Engineering Capstone Project - 2026
            </p>
          </div>
        </div>

        <div className="about-content">
          {/* Logos Section */}
          <div className="about-logos">
            <img 
              src="/CodyMaverickLogo.jpeg" 
              alt="Cody Maverick Logo" 
              className="about-logo about-logo--main"
            />
            <img 
              src="/CourseLogo.png" 
              alt="Course Logo" 
              className="about-logo about-logo--course"
            />
          </div>

          {/* Course Information */}
          <div className="about-section">
            <h2 className="about-section-title">Course Information</h2>
            <div className="about-info-grid">
              <div className="about-info-item">
                <span className="about-info-label">Course:</span>
                <span className="about-info-value">SE4450: Capstone Project</span>
              </div>
              <div className="about-info-item">
                <span className="about-info-label">Advisor:</span>
                <span className="about-info-value">Dr. Shaimaa Ali</span>
              </div>
              <div className="about-info-item">
                <span className="about-info-label">Instructor:</span>
                <span className="about-info-value">Dr. AK Ouda</span>
              </div>
            </div>
          </div>

          {/* Project Mission */}
          <div className="about-section">
            <h2 className="about-section-title">Project Mission</h2>
            <div className="about-mission">
              <p>
                Our mission is to build an AI-powered financial management tool that
                simplifies investing by offering personalized recommendations, real-time insights and
                portfolio tracking – making smart investing accessible and efficient for everyone. The
                objective and scope of the project is to create a platform where all investors, retail or
                otherwise, can view North American publicly listed stocks and receive recommendations
                within defined buckets and risk parameters.
              </p>
            </div>
          </div>

          {/* Problem Statement */}
          <div className="about-section">
            <h2 className="about-section-title">Problem Statement</h2>
            <div className="about-problem-statement">
              <p>
                Many retail investors and even experienced professionals struggle with navigating
                the overwhelming amount of financial data available in today's market. The primary
                challenges lie in making informed investment decisions with limited time and data
                that is spread over far too many platforms. Investors are faced with:
              </p>
              
              <ul className="about-problem-list">
                <li>
                  <strong>Information Overload:</strong> Stock markets provide vast amount of data, but making
                  sense of it and conducting analysis in a timely and actionable manner is difficult.
                </li>
                <li>
                  <strong>Time Constraints:</strong> Most retail investors don't have the time to analyze financial
                  data deeply and need real-time recommendations to keep up with market
                  changes.
                </li>
                <li>
                  <strong>Difficulty in Portfolio Tracking:</strong> Maintaining an optimized portfolio and tracking its
                  performance against market benchmarks is cumbersome and often requires
                  manually pulling data from many sources.
                </li>
              </ul>

              <p className="about-problem-conclusion">
                There is a distinct need for a personalized, AI-driven tool that simplifies investment
                decision-making, performance tracking, and overall portfolio maintenance.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

