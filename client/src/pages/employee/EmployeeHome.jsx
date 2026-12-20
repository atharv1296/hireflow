import PageMeta from '../../components/common/PageMeta';
import EmployeeHero from '../../components/employee/EmployeeHero';

export default function EmployeeHome() {
  return (
    <div className="flex flex-1 flex-col">
      <PageMeta
        title="Employee Portal"
        description="HireFlow internal employee portal for authorized recruitment team members, hiring managers, and interviewers."
      />
      <EmployeeHero />
    </div>
  );
}
