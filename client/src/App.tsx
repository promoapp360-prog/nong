import { Route, Switch } from "wouter";
import Home from "./pages/Home";
import Payment from "./pages/Payment";
import OrderStatus from "./pages/OrderStatus";
import Privacy from "./pages/Privacy";
import Admin from "./pages/Admin";

export default function App() {
  return (
    <Switch>
      <Route path="/pagamento/:id" component={Payment} />
      <Route path="/ordine/:id" component={OrderStatus} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/admin" component={Admin} />
      <Route component={Home} />
    </Switch>
  );
}
