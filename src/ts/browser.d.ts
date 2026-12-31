declare const Chart: any, ChartZoom: any, CryptoJS: any;
interface CardBody extends HTMLElement {
  _wtCollapseTimer?: ReturnType<typeof setTimeout>;
  _wtCollapseListener?: EventListener;
}
interface CollapsibleCard extends HTMLElement {
  _wtRefreshGoal?: () => void;
  _wtExpandWithoutPersist?: () => void;
}
