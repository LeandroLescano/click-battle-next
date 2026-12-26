import {IconProp} from "@fortawesome/fontawesome-svg-core";
import {faArrowLeft} from "@fortawesome/free-solid-svg-icons";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import Link from "next/link";
import React from "react";
import {Card, CardBody, CardHeader, Container} from "react-bootstrap";

import {RankingList} from "components/RankingList";
import UpdatedTime from "components/UpdatedTime";
import {getServerTranslations} from "i18n/server";
import {customInitApp} from "lib/firebase-admin-config";
import {loadClassicRanking} from "lib/ranking/loadClassic";

customInitApp();

const Ranking = async () => {
  const {t} = await getServerTranslations("translation");
  const {users, lastUpdate} = await loadClassicRanking();

  return (
    <Container fluid="md" className="p-2 h-100">
      <Card className="h-100">
        <CardHeader>
          <section className="d-flex flex-lg-row align-items-lg-end justify-content-between mb-0 gap-lg-0 gap-2">
            <span className="flex-fill d-flex gap-4 align-items-lg-end align-items-center">
              <Link
                href="/legacy"
                aria-label={t("Go Back!")}
                className="btn-click small p-2 btn-back mb-2 float-lg-start"
              >
                <FontAwesomeIcon
                  icon={faArrowLeft as IconProp}
                  size="xs"
                  className="mx-2"
                />
              </Link>
              <h1 className="mb-0">Click masters</h1>
            </span>
            <UpdatedTime text={t("Last update") + ":"} date={lastUpdate} />
          </section>
        </CardHeader>
        <CardBody className="d-flex flex-column h-100 overflow-y-auto p-1">
          <RankingList users={users} />
        </CardBody>
      </Card>
    </Container>
  );
};

export default Ranking;
