import { useLocation } from 'react-router-dom';

type RouteTransitionProps = {
  children: React.ReactNode;
};

export function RouteTransition({ children }: RouteTransitionProps) {
  const location = useLocation();

  return (
    <div key={location.pathname} className="motion-route">
      {children}
    </div>
  );
}
